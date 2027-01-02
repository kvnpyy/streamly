import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi, beforeEach } from "vitest";

vi.mock("server-only", () => ({}));

describe("vod transcode job memory eviction", () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it("wipe removes registered jobs from the in-memory map", async () => {
    const mod = await import("@/lib/vod-transcode");
    mod.__resetVodTranscodeJobsForTests();
    const dir = await fs.mkdtemp(path.join(os.tmpdir(), "streamly-tc-"));
    const key = "evict-test-key0";
    mod.__registerTranscodeJobForTests({
      key,
      dir,
      upstream: "http://127.0.0.1/example-movie.mp4",
      proc: null,
      lastViewerAt: 0,
      hasPlayerViewer: false,
    });
    expect(mod.__getVodTranscodeJobForTests(key)).toBeDefined();
    await mod.__wipeTranscodeJobForTests(dir, key, "test");
    expect(mod.__getVodTranscodeJobForTests(key)).toBeUndefined();
  });

  it("evictIdleFinishedTranscodeJobsFromMemory returns a count", async () => {
    const mod = await import("@/lib/vod-transcode");
    mod.__resetVodTranscodeJobsForTests();
    const n = await mod.evictIdleFinishedTranscodeJobsFromMemory();
    expect(typeof n).toBe("number");
  });
});