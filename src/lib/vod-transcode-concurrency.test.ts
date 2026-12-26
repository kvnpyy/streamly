import { EventEmitter } from "node:events";
import type { ChildProcess } from "node:child_process";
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
        const probe = new EventEmitter() as MockProc;
        probe.pid = 1;
        probe.exitCode = null;
        probe.kill = () => {};
        queueMicrotask(() => probe.emit("close", 0));
        return probe;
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
});