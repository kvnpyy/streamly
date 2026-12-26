import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
import { spawn as nodeSpawn } from "node:child_process";
import { vi } from "vitest";

vi.mock("server-only", () => ({}));
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { shouldIdleStopFfmpeg } from "./vod-transcode-plan";
import {
  __activeTranscodeCountForTests,
  __getVodTranscodeJobForTests,
  __registerTranscodeJobForTests,
  __maxIdleSweepDepthForTests,
  __reapOrphanFfmpegForTests,
  __resetVodTranscodeJobsForTests,
  __sweepIdleTranscodeJobsForTests,
  __wipeTranscodeJobForTests,
} from "./vod-transcode";

type MockProc = EventEmitter & {
  pid: number;
  exitCode: number | null;
  kill(signal?: string): void;
};

let nextPid = 5000;

function mockProc(): MockProc {
  const proc = new EventEmitter() as MockProc;
  proc.pid = nextPid++;
  proc.exitCode = null;
  proc.kill = () => {
    proc.exitCode = 0;
    proc.emit("close", 0);
  };
  return proc;
}

function mockPsProc(stdoutText = "", delayMs = 0): MockProc {
  const probe = new EventEmitter() as MockProc;
  const stdout = new EventEmitter();
  Object.assign(probe, { stdout });
  probe.pid = 1;
  probe.exitCode = null;
  probe.kill = () => {
    probe.exitCode = 0;
    probe.emit("close", 0);
  };
  const finish = () => {
    if (stdoutText) stdout.emit("data", Buffer.from(stdoutText));
    probe.emit("close", 0);
  };
  if (delayMs > 0) {
    setTimeout(finish, delayMs);
  } else {
    queueMicrotask(finish);
  }
  return probe;
}

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  return {
    ...actual,
    spawn: vi.fn((cmd: string, args: string[]) => {
      if (args[0] === "-version") {
        const probe = new EventEmitter() as MockProc;
        probe.pid = 1;
        probe.exitCode = null;
        probe.kill = () => {};
        queueMicrotask(() => probe.emit("close", 0));
        return probe;
      }
      if (cmd === "ps") {
        return mockPsProc();
      }
      return mockProc();
    }),
  };
});

describe("vod transcode concurrency regressions", () => {
  const root = path.join(process.cwd(), ".cache", "vod-transcode-test");

  beforeEach(() => {
    nextPid = 5000;
    __resetVodTranscodeJobsForTests();
    process.env.STREAM_VOD_TRANSCODE = "1";
    process.env.STREAM_TRANSCODE_MAX_JOBS = "2";
    process.env.STREAM_TRANSCODE_IDLE_MS = "60000";
    process.env.STREAM_TRANSCODE_CACHE_DIR = root;
  });

  afterEach(() => {
    __resetVodTranscodeJobsForTests();
    vi.clearAllMocks();
  });

  it("marks wiped seek siblings aborted so pre-spawn work cannot register ffmpeg", async () => {
    const dir = path.join(root, "seek-wipe");
    const job = __registerTranscodeJobForTests({
      key: "seek-wipe",
      upstream: "http://example/movie.mkv",
      dir,
      spawnEpoch: 0,
    });
    await __wipeTranscodeJobForTests(dir, job.key, "seek-sibling");
    expect(__getVodTranscodeJobForTests(job.key)).toBeUndefined();
    expect(job.aborted).toBe(true);
    expect(job.spawnEpoch).toBe(1);
    expect(job.suppressExitContinue).toBe(true);
  });

  it("idle sweep stops incomplete encodes after the viewer goes idle", async () => {
    const dir = path.join(root, "idle-job");
    await mkdir(dir, { recursive: true });
    await writeFile(
      path.join(dir, "index.m3u8"),
      "#EXTM3U\n#EXTINF:4.0,\nseg_00000.m4s\n",
      "utf8"
    );
    const proc = mockProc();
    __registerTranscodeJobForTests({
      key: "idle-job",
      upstream: "http://example/movie.mkv",
      dir,
      proc: proc as unknown as ChildProcess,
      lastViewerAt: Date.now() - 120_000,
      state: "running",
    });
    expect(
      shouldIdleStopFfmpeg({
        viewerActive: false,
        ffmpegRunning: true,
        playlistComplete: false,
      })
    ).toBe(true);
    const kill = vi.spyOn(proc, "kill");
    await __sweepIdleTranscodeJobsForTests();
    await new Promise((r) => setTimeout(r, 50));
    expect(kill).toHaveBeenCalled();
  });

  it("does not count wiped jobs toward active transcode slots", async () => {
    const dir = path.join(root, "slot-a");
    const proc = mockProc();
    __registerTranscodeJobForTests({
      key: "slot-a",
      upstream: "http://example/a.mkv",
      dir,
      proc: proc as unknown as ChildProcess,
      state: "running",
    });
    expect(__activeTranscodeCountForTests()).toBe(1);
    await __wipeTranscodeJobForTests(dir, "slot-a", "seek-sibling");
    expect(__activeTranscodeCountForTests()).toBe(0);
  });

  it("reaps orphan pid files that are not owned by tracked jobs", async () => {
    const dir = path.join(root, "orphan00000000000000000000000001");
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, ".ffmpeg.pid"), "99001\n", "utf8");
    const killSpy = vi.spyOn(process, "kill").mockImplementation(() => true);
    await __reapOrphanFfmpegForTests();
    expect(killSpy).toHaveBeenCalledWith(99001, "SIGTERM");
    killSpy.mockRestore();
  });

  it("runs ps at most once when many unowned cache dirs exist", async () => {
    const orphanDir = path.join(root, "orphan-ffmpeg-target");
    await mkdir(orphanDir, { recursive: true });
    for (let i = 0; i < 24; i += 1) {
      await mkdir(path.join(root, `idle-cache-dir-${String(i).padStart(2, "0")}`), {
        recursive: true,
      });
    }
    const psLines = `88001 ffmpeg -i ${orphanDir}/source.mkv -f hls out.m3u8\n`;
    const spawnMock = vi.mocked(nodeSpawn);
    let psSpawns = 0;
    spawnMock.mockImplementation((cmd: string, args: readonly string[]) => {
      if (args[0] === "-version") {
        const probe = new EventEmitter() as MockProc;
        probe.pid = 1;
        probe.exitCode = null;
        probe.kill = () => {};
        queueMicrotask(() => probe.emit("close", 0));
        return probe as unknown as ChildProcess;
      }
      if (cmd === "ps") {
        psSpawns += 1;
        return mockPsProc(psLines) as unknown as ChildProcess;
      }
      return mockProc() as unknown as ChildProcess;
    });
    const killSpy = vi.spyOn(process, "kill").mockImplementation(() => true);
    await __reapOrphanFfmpegForTests();
    expect(psSpawns).toBe(1);
    expect(killSpy).toHaveBeenCalledWith(88001, "SIGKILL");
    killSpy.mockRestore();
  });

  it("does not run overlapping idle sweeps concurrently", async () => {
    const orphanDir = path.join(root, "overlap-sweep-dir");
    await mkdir(orphanDir, { recursive: true });
    const spawnMock = vi.mocked(nodeSpawn);
    spawnMock.mockImplementation((cmd: string, args: readonly string[]) => {
      if (args[0] === "-version") {
        const probe = new EventEmitter() as MockProc;
        probe.pid = 1;
        probe.exitCode = null;
        probe.kill = () => {};
        queueMicrotask(() => probe.emit("close", 0));
        return probe as unknown as ChildProcess;
      }
      if (cmd === "ps") {
        return mockPsProc("", 80) as unknown as ChildProcess;
      }
      return mockProc() as unknown as ChildProcess;
    });
    const first = __sweepIdleTranscodeJobsForTests();
    await new Promise((r) => setTimeout(r, 5));
    const second = __sweepIdleTranscodeJobsForTests();
    await Promise.all([first, second]);
    expect(__maxIdleSweepDepthForTests()).toBe(1);
  });
});