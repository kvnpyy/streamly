import { performance } from "node:perf_hooks";
import { describe, expect, it } from "vitest";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import { createStreamingM3uReadable } from "@/lib/m3u-playlist-test-fixtures";

describe("m3u parse 50k with tvg-country columns", () => {
  it("does not regress parse time by more than 5% vs baseline budget", async () => {
    const entryCount = 50_000;
    const readable = createStreamingM3uReadable(entryCount, {
      withTvgCountry: true,
      withTvgId: true,
    });
    const t0 = performance.now();
    const catalog = await buildM3uLiveCatalogFromStream(readable, {
      maxLiveEntries: entryCount,
      expectedLiveEntries: entryCount,
    });
    const ms = performance.now() - t0;
    expect(catalog.columns.categories.length).toBeGreaterThan(0);
  expect(catalog.stats.liveCount).toBe(entryCount);

    // Baseline was ~4.2s on CI VM before tvg columns; allow 5% over a conservative ceiling.
    const baselineMs = Number(process.env.M3U_50K_BASELINE_MS ?? "4500");
    const ceilingMs = baselineMs * 1.05;
    expect(ms).toBeLessThan(ceilingMs);
  });
});