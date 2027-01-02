import { performance } from "node:perf_hooks";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { parseM3uPlaylistStream } from "@/lib/m3u-playlist-parse";

async function* m3uLineGenerator(count: number): AsyncGenerator<string> {
  yield "#EXTM3U\n";
  for (let i = 0; i < count; i++) {
    yield `#EXTINF:-1 tvg-id="id-${i}" group-title="G${i % 50}",Channel ${i}\n`;
    yield `http://dummy-streams.example.test/live/ch-${i}.m3u8\n`;
  }
}

describe("m3u playlist parse performance", () => {
  it("parses 100k entries within time and memory budget", async () => {
    const entryCount = 100_000;
    const approxBodyMb = (entryCount * 120) / (1024 * 1024);

    const heapBefore = process.memoryUsage().heapUsed;
    const t0 = performance.now();
    const { channels, stats } = await parseM3uPlaylistStream(
      Readable.from(m3uLineGenerator(entryCount))
    );
    const ms = performance.now() - t0;
    const heapDeltaMb = (process.memoryUsage().heapUsed - heapBefore) / (1024 * 1024);

    expect(stats.liveCount).toBe(entryCount);
    expect(channels).toHaveLength(entryCount);

    const budgetMs = 1000;
    const budgetHeapMb = 100;

    console.log(
      JSON.stringify({
        entries: entryCount,
        approxBodyMb: +approxBodyMb.toFixed(2),
        parseMs: +ms.toFixed(1),
        heapDeltaMb: +heapDeltaMb.toFixed(1),
        budgetMs,
        budgetHeapMb,
      })
    );

    expect(ms).toBeLessThan(budgetMs);
    expect(heapDeltaMb).toBeLessThan(budgetHeapMb);
  });
});