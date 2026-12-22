import { EventEmitter } from "node:events";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type MockProc = EventEmitter & {
  stderr: EventEmitter;
  killed: boolean;
  exitCode: number | null;
  kill(signal?: string): void;
};

const remuxProcs: MockProc[] = [];

function makeMockProc(): MockProc {
  const proc = new EventEmitter() as MockProc;
  proc.stderr = new EventEmitter();
  proc.killed = false;
  proc.exitCode = null;
  proc.kill = (signal?: string) => {
    proc.killed = true;
    proc.emit("exit", signal === "SIGKILL" ? null : 0, signal ?? null);
  };
  remuxProcs.push(proc);
  return proc;
}

vi.mock("node:child_process", async (importOriginal) => {
  const actual = await importOriginal<typeof import("node:child_process")>();
  return {
    ...actual,
    spawn: vi.fn((cmd: string, args: string[], opts?: { stdio?: unknown }) => {
      if (args[0] === "-version") {
        const probe = new EventEmitter() as MockProc;
        probe.stderr = new EventEmitter();
        probe.killed = false;
        probe.exitCode = null;
        probe.kill = () => {
          probe.killed = true;
        };
        queueMicrotask(() => probe.emit("close", 0));
        return probe;
      }
      const proc = makeMockProc();
      const outDir = args[args.indexOf("-hls_segment_filename") + 1];
      const dir = path.dirname(outDir);
      queueMicrotask(async () => {
        await mkdir(dir, { recursive: true });
        await writeFile(
          path.join(dir, "index.m3u8"),
          "#EXTM3U\n#EXTINF:4.0,\nseg_00000.ts\n",
          "utf8"
        );
        const idx = remuxProcs.length;
        if (idx === 1) {
          queueMicrotask(() => proc.emit("exit", 1, null));
        }
      });
      return proc;
    }),
  };
});

import {
  __getLiveRemuxJobForTests,
  __resetLiveRemuxJobsForTests,
  handleLiveCopyRemux,
} from "./live-copy-remux";

const UPSTREAM = "https://cdn.example/live.m3u8";
const REQUEST_URL =
  "http://127.0.0.1/api/stream?u=https%3A%2F%2Fcdn.example%2Flive.m3u8&type=hls&remux=copy";

describe("live copy remux ffmpeg lifecycle", () => {
  beforeEach(() => {
    remuxProcs.length = 0;
    __resetLiveRemuxJobsForTests();
    process.env.STREAM_LIVE_REMUX = "1";
    process.env.STREAM_LIVE_REMUX_DIR = path.join(
      process.cwd(),
      ".cache",
      "live-remux-test"
    );
    process.env.STREAM_FFMPEG_PATH = "/usr/bin/ffmpeg";
  });

  afterEach(() => {
    __resetLiveRemuxJobsForTests();
    delete process.env.STREAM_LIVE_REMUX_DIR;
    vi.clearAllMocks();
  });

  it("restarts ffmpeg after an early exit instead of serving a frozen playlist", async () => {
    // Includes a 1.1s backoff wait after a quick ffmpeg exit.
    const first = await handleLiveCopyRemux({
      requestUrl: REQUEST_URL,
      upstream: UPSTREAM,
      media: null,
      head: false,
      mode: "copy",
    });
    expect(first.status).toBe(200);
    expect(remuxProcs).toHaveLength(1);
    await new Promise((r) => setTimeout(r, 20));
    const jobAfterExit = __getLiveRemuxJobForTests(UPSTREAM, "copy");
    expect(jobAfterExit?.proc).toBeNull();

    const duringBackoff = await handleLiveCopyRemux({
      requestUrl: REQUEST_URL,
      upstream: UPSTREAM,
      media: null,
      head: false,
      mode: "copy",
    });
    expect(duringBackoff.status).toBe(503);
    expect(duringBackoff.extraHeaders?.["retry-after"]).toBeDefined();
    expect(String(duringBackoff.body)).toContain("restarting");

    await new Promise((r) => setTimeout(r, 1100));

    const afterRestart = await handleLiveCopyRemux({
      requestUrl: REQUEST_URL,
      upstream: UPSTREAM,
      media: null,
      head: false,
      mode: "copy",
    });
    expect(remuxProcs.length).toBeGreaterThanOrEqual(2);
    expect(afterRestart.status).toBe(200);
    const jobRunning = __getLiveRemuxJobForTests(UPSTREAM, "copy");
    expect(jobRunning?.proc).not.toBeNull();
    expect(typeof afterRestart.body).toBe("string");
    expect(afterRestart.body as string).toContain("seg_00000.ts");
  }, 15_000);
});