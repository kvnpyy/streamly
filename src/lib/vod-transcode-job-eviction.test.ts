import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

vi.mock("@/lib/vod-source-cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/vod-source-cache")>();
  return {
    ...actual,
    isVodSourceCacheEnabled: () => false,
    isVodSourceComplete: async () => true,
  };
});

describe("vod transcode finished job memory eviction", () => {
  afterEach(async () => {
    const mod = await import("@/lib/vod-transcode");
    mod.__resetVodTranscodeJobsForTests();
  });

  it("sweeps finished idle jobs and clears alignment state", async () => {
    const mod = await import("@/lib/vod-transcode");
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "streamly-tc-evict-"));
    const key = "evict-finished-job";
    const manifest = [
      "#EXTM3U",
      "#EXT-X-VERSION:7",
      "#EXT-X-TARGETDURATION:4",
      "#EXTINF:4.0,",
      "seg_00000.m4s",
      "#EXT-X-ENDLIST",
    ].join("\n");
    await fs.writeFile(path.join(dir, "index.m3u8"), manifest, "utf8");
    await fs.writeFile(path.join(dir, "seg_00000.m4s"), Buffer.alloc(256));

    mod.__registerTranscodeJobForTests({
      key,
      dir,
      upstream: "http://127.0.0.1/example-movie.mp4",
      proc: null,
      state: "ready",
      durationSec: 4,
      startOffsetSec: 0,
      lastViewerAt: 0,
      hasPlayerViewer: false,
    });
    mod.__timelineAlignStateSetForTests(dir);

    expect(mod.__getVodTranscodeJobForTests(key)).toBeDefined();
    expect(mod.__timelineAlignStateSizeForTests()).toBe(1);

    const evicted = await mod.evictIdleFinishedTranscodeJobsFromMemory();
    expect(evicted).toBe(1);
    expect(mod.__getVodTranscodeJobForTests(key)).toBeUndefined();
    expect(mod.__timelineAlignStateSizeForTests()).toBe(0);
  });

  it("wipe removes registered jobs immediately", async () => {
    const mod = await import("@/lib/vod-transcode");
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "streamly-tc-wipe-"));
    const key = "wipe-job-key0";
    mod.__registerTranscodeJobForTests({
      key,
      dir,
      upstream: "http://127.0.0.1/example-movie.mp4",
      proc: null,
      lastViewerAt: 0,
      hasPlayerViewer: false,
    });
    mod.__timelineAlignStateSetForTests(dir);
    await mod.__wipeTranscodeJobForTests(dir, key, "test");
    expect(mod.__getVodTranscodeJobForTests(key)).toBeUndefined();
    expect(mod.__timelineAlignStateSizeForTests()).toBe(0);
  });
});