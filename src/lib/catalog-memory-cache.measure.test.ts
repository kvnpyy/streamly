import { describe, expect, it } from "vitest";
import { LIVE_CATALOG_MAX_CACHE_BYTES, LIVE_CATALOG_MAX_CACHE_ENTRIES } from "@/lib/catalog-memory-cache";
import {
  buildXtreamLiveColumns,
  buildXtreamSeriesColumns,
  buildXtreamVodColumns,
  xtreamLiveColumnsByteLength,
  xtreamSeriesColumnsByteLength,
  xtreamVodColumnsByteLength,
} from "@/lib/xtream-compact-catalog";
import { bundleSeriesWithIndex, bundleVodWithIndex } from "@/lib/vod-catalog-bundle";
import type { Category, LiveStream } from "@/lib/xtream-types";

function sampleCategories(n: number): Category[] {
  return Array.from({ length: n }, (_, i) => ({
    category_id: String(i + 1),
    category_name: `Category ${i}`,
    parent_id: 0,
  }));
}

describe("catalog memory cache sizing (measured compact bytes)", () => {
  it("keeps twelve measured compact catalogs within the byte budget", () => {
    const categories = sampleCategories(120);
    const vodStreams = Array.from({ length: 8_000 }, (_, i) => ({
      num: i + 1,
      stream_id: i + 1,
      name: `Movie ${i} · EN`,
      stream_type: "movie" as const,
      category_id: String((i % 120) + 1),
      stream_icon: "http://cdn.example/poster.png",
      added: String(1_700_000_000 + i),
      rating: "7.2",
      rating_5based: 3.6,
      container_extension: "mkv",
    }));
    const vodCols = buildXtreamVodColumns(
      bundleVodWithIndex(categories, vodStreams)
    );
    const vodBytes = xtreamVodColumnsByteLength(vodCols);

    const seriesStreams = Array.from({ length: 4_000 }, (_, i) => ({
      num: i + 1,
      series_id: i + 1,
      name: `Show ${i}`,
      cover: "http://cdn.example/cover.jpg",
      category_id: String((i % 120) + 1),
    }));
    const seriesCols = buildXtreamSeriesColumns(
      bundleSeriesWithIndex(categories, seriesStreams)
    );
    const seriesBytes = xtreamSeriesColumnsByteLength(seriesCols);

    const liveStreams: LiveStream[] = Array.from({ length: 6_000 }, (_, i) => ({
      num: i + 1,
      stream_id: i + 1,
      name: `Channel ${i} HD`,
      stream_type: "live",
      stream_icon: "http://cdn.example/icon.png",
      added: "1700000000",
      category_id: String((i % 120) + 1),
      tv_archive: 0,
      direct_source: `http://cdn.example/live/${i}/index.m3u8`,
    }));
    const liveIndex: Record<string, number[]> = {};
    for (const s of liveStreams) {
      const b = liveIndex[s.category_id] ?? [];
      b.push(s.stream_id);
      liveIndex[s.category_id] = b;
    }
    const liveCols = buildXtreamLiveColumns(
      categories,
      liveStreams,
      Object.fromEntries(Object.entries(liveIndex).map(([k, v]) => [k, v.length])),
      liveIndex
    );
    const liveBytes = xtreamLiveColumnsByteLength(liveCols);

    const perPlaylist = vodBytes + seriesBytes + liveBytes;
    const fourPlaylists = perPlaylist * 4;
    expect(vodBytes).toBeLessThan(20 * 1024 * 1024);
    expect(seriesBytes).toBeLessThan(12 * 1024 * 1024);
    expect(liveBytes).toBeLessThan(16 * 1024 * 1024);
    expect(fourPlaylists).toBeLessThan(LIVE_CATALOG_MAX_CACHE_BYTES);
    expect(LIVE_CATALOG_MAX_CACHE_ENTRIES).toBe(12);
  });
});