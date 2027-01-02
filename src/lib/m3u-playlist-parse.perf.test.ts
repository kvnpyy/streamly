import { performance } from "node:perf_hooks";
import { describe, expect, it, vi } from "vitest";
import { buildLiveCatalogFromM3uBodyStream } from "@/lib/m3u-playlist-catalog";
import {
  approximateM3uBodyBytes,
  createStreamingM3uReadable,
} from "@/lib/m3u-playlist-test-fixtures";

vi.mock("server-only", () => ({}));

function maybeGc() {
  const g = globalThis as { gc?: () => void };
  g.gc?.();
}

function memorySnapshot() {
  const mu = process.memoryUsage();
  return { heapUsed: mu.heapUsed, rss: mu.rss };
}

describe("m3u playlist parse performance", () => {
  it("builds 100k-entry catalog from a streaming ~20MB body within budgets", async () => {
    const entryCount = 100_000;
    const approxBodyMb = approximateM3uBodyBytes(entryCount) / (1024 * 1024);

    maybeGc();
    const baseline = memorySnapshot();
    const body = createStreamingM3uReadable(entryCount);

    const t0 = performance.now();
    const built = await buildLiveCatalogFromM3uBodyStream(body, {
      expectedLiveEntries: entryCount,
    });
    const buildMs = performance.now() - t0;
    const peak = memorySnapshot();

    expect(built.stats.liveCount).toBe(entryCount);
    expect(built.streams).toHaveLength(entryCount);
    expect(built.streams[0]!.stream_id).toBe(1);
    expect(built.streams.at(-1)!.stream_id).toBe(entryCount);
    expect(built.m3uStreamUrlPrefix).toMatch(/^https?:\/\//);

    const retainedCatalog = {
      categories: built.categories,
      streams: built.streams,
      countByCategoryId: built.countByCategoryId,
      streamIdsByCategory: built.streamIdsByCategory,
      m3uStreamUrlPrefix: built.m3uStreamUrlPrefix,
    };
    maybeGc();
    const settled = memorySnapshot();

    const heapDeltaMb = (peak.heapUsed - baseline.heapUsed) / (1024 * 1024);
    const rssDeltaMb = (peak.rss - baseline.rss) / (1024 * 1024);
    const retainedHeapMb =
      (settled.heapUsed - baseline.heapUsed) / (1024 * 1024);
    const retainedJsonMb =
      Buffer.byteLength(JSON.stringify(retainedCatalog), "utf8") / (1024 * 1024);

    const budgetMs = 1000;
    const budgetPeakHeapMb = 85;
    const budgetRetainedHeapMb = 58;
    const budgetRetainedJsonMb = 28;
    const budgetBytesPerStream = 200;

    console.log(
      JSON.stringify({
        entries: entryCount,
        approxBodyMb: +approxBodyMb.toFixed(2),
        fullBuildMs: +buildMs.toFixed(1),
        peakHeapDeltaMb: +heapDeltaMb.toFixed(1),
        peakRssDeltaMb: +rssDeltaMb.toFixed(1),
        retainedHeapDeltaMb: +retainedHeapMb.toFixed(1),
        retainedCatalogJsonMb: +retainedJsonMb.toFixed(1),
        bytesPerStream: +built.bytesPerStream.toFixed(1),
        urlPrefixChars: built.m3uStreamUrlPrefix?.length ?? 0,
        budgetMs,
        budgetPeakHeapMb,
        budgetRetainedHeapMb,
        budgetRetainedJsonMb,
        budgetBytesPerStream,
      })
    );

    expect(buildMs).toBeLessThan(budgetMs);
    expect(heapDeltaMb).toBeLessThan(budgetPeakHeapMb);
    expect(retainedHeapMb).toBeLessThan(budgetRetainedHeapMb);
    expect(retainedJsonMb).toBeLessThan(budgetRetainedJsonMb);
    expect(built.bytesPerStream).toBeLessThan(budgetBytesPerStream);
  });
});