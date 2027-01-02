import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { encodeM3uCatalogDiskFile } from "@/lib/m3u-column-binary";
import { buildM3uLiveCatalogReferenceMain } from "@/lib/reference-main/m3u-playlist-parse";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import { createStreamingM3uReadable } from "@/lib/m3u-playlist-test-fixtures";

const ENTRY_COUNT = 50_000;
const RUNS = 21;

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 === 0 ? (s[mid - 1]! + s[mid]!) / 2 : s[mid]!;
}

async function parse50kProductionMs(): Promise<number> {
  const readable = createStreamingM3uReadable(ENTRY_COUNT, {
    withTvgCountry: true,
    withTvgId: true,
  });
  const t0 = performance.now();
  await buildM3uLiveCatalogFromStream(readable, {
    maxLiveEntries: ENTRY_COUNT,
    expectedLiveEntries: ENTRY_COUNT,
  });
  return performance.now() - t0;
}

async function parse50kReferenceMainMs(): Promise<number> {
  const readable = createStreamingM3uReadable(ENTRY_COUNT, {
    withTvgCountry: true,
    withTvgId: true,
  });
  const t0 = performance.now();
  await buildM3uLiveCatalogReferenceMain(readable, {
    maxLiveEntries: ENTRY_COUNT,
    expectedLiveEntries: ENTRY_COUNT,
  });
  return performance.now() - t0;
}

describe("m3u parse 50k with tvg attrs", () => {
  it("production ingest stays within 5% of frozen main parser (alternating medians)", async () => {
    const mainMs: number[] = [];
    const prMs: number[] = [];
    for (let i = 0; i < RUNS; i++) {
      mainMs.push(await parse50kReferenceMainMs());
      prMs.push(await parse50kProductionMs());
    }
    const mainMedian = median(mainMs);
    const prMedian = median(prMs);
    expect(prMedian).toBeLessThanOrEqual(mainMedian * 1.05 + 0.5);
  }, 120_000);

  it("encoded catalog does not retain per-channel tvg-id strings", async () => {
    const without = await buildM3uLiveCatalogReferenceMain(
      createStreamingM3uReadable(ENTRY_COUNT, {
        withTvgCountry: true,
        withTvgId: true,
      }),
      {
        maxLiveEntries: ENTRY_COUNT,
        expectedLiveEntries: ENTRY_COUNT,
      }
    );
    const withIso = await buildM3uLiveCatalogFromStream(
      createStreamingM3uReadable(ENTRY_COUNT, {
        withTvgCountry: true,
        withTvgId: true,
      }),
      {
        maxLiveEntries: ENTRY_COUNT,
        expectedLiveEntries: ENTRY_COUNT,
      }
    );
    const expires = Date.now() + 86_400_000;
    const baseBytes = encodeM3uCatalogDiskFile(
      without.columns,
      expires,
      without.columns.countByCategoryId
    ).length;
    const isoBytes = encodeM3uCatalogDiskFile(
      withIso.columns,
      expires,
      withIso.columns.countByCategoryId
    ).length;
    const delta = isoBytes - baseBytes;
    const perStream = delta / ENTRY_COUNT;
    expect(perStream).toBeLessThan(8);
    expect(isoBytes).toBeLessThanOrEqual(baseBytes * 1.08);
  }, 60_000);
});