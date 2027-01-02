import { describe, expect, it } from "vitest";
import { listSeriesItemsFromBundle, listVodItemsFromBundle } from "@/lib/vod-catalog-items-server";
import {
  buildXtreamLiveColumns,
  buildXtreamSeriesColumns,
  buildXtreamVodColumns,
  materializeAllLiveStreams,
  materializeAllSeriesItems,
  materializeAllVodStreams,
  seriesCatalogBundleFull,
  seriesItemLookup,
  vodCatalogBundleFull,
  vodStreamLookup,
} from "@/lib/xtream-compact-catalog";
import { bundleSeriesWithIndex, bundleVodWithIndex } from "@/lib/vod-catalog-bundle";
import type { LiveStream, SeriesItem, VodStream } from "@/lib/xtream-types";
import { searchLiveCatalog } from "@/lib/live-catalog-search-server";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
import type { SeriesCacheEntry, VodCacheEntry } from "@/lib/vod-catalog-server-cache-types";

function stableStringify(value: unknown): string {
  return JSON.stringify(value, (_k, v) =>
    v && typeof v === "object" && !Array.isArray(v)
      ? Object.keys(v)
          .sort()
          .reduce((o: Record<string, unknown>, key) => {
            o[key] = (v as Record<string, unknown>)[key];
            return o;
          }, {})
      : v
  );
}

const vodReference = bundleVodWithIndex(
  [{ category_id: "2", category_name: "Drama", parent_id: 0 }],
  [
    {
      num: 3,
      stream_id: 9001,
      name: "Parity Film",
      title: "Parity",
      year: "2023",
      stream_type: "movie",
      category_id: "2",
      stream_icon: "http://cdn.example/a.jpg",
      rating: "8.1",
      rating_5based: 4.0,
      added: "1699900000",
      container_extension: "mp4",
      direct_source: "http://cdn.example/movie.mp4",
    },
  ]
);

const seriesReference = bundleSeriesWithIndex(
  [{ category_id: "3", category_name: "Sci-Fi", parent_id: 0 }],
  [
    {
      num: 1,
      series_id: 7001,
      name: "Parity Show",
      title: "Parity",
      cover: "http://cdn.example/c.jpg",
      category_id: "3",
      rating: "9.0",
      releaseDate: "2022-01-01",
      plot: "Test plot",
    },
  ]
);

const liveStreams: LiveStream[] = [
  {
    num: 9,
    stream_id: 501,
    name: "Parity News",
    stream_type: "live",
    category_id: "7",
    stream_icon: "http://cdn.example/i.png",
    added: "1680000000",
    tv_archive: 1,
    epg_channel_id: "parity.news",
    direct_source: "http://cdn.example/live.m3u8",
  },
];
const liveCategories = [
  { category_id: "7", category_name: "News", parent_id: 0 },
];
const liveIndex = buildStreamIdsByCategory(liveStreams);

describe("Xtream catalog API payload parity (compact vs full bundle)", () => {
  it("VOD catalog + items match full bundle materialization", () => {
    const cols = buildXtreamVodColumns(vodReference);
    const entry: VodCacheEntry = {
      bundle: { ...vodReference, streams: [] },
      index: vodReference.idsByCategory,
      streamById: vodStreamLookup(cols),
      vodColumns: cols,
      at: Date.now(),
    };
    const full = vodCatalogBundleFull(entry);
    expect(stableStringify(full)).toBe(stableStringify(vodReference));

    const page = listVodItemsFromBundle(full, entry.streamById, {
      categoryId: "all",
      limit: 50,
    });
    const refPage = listVodItemsFromBundle(vodReference, vodStreamByIdFrom(vodReference.streams), {
      categoryId: "all",
      limit: 50,
    });
    expect(stableStringify(page)).toBe(stableStringify(refPage));
  });

  it("series catalog + items match full bundle materialization", () => {
    const cols = buildXtreamSeriesColumns(seriesReference);
    const entry: SeriesCacheEntry = {
      bundle: { ...seriesReference, streams: [] },
      index: seriesReference.idsByCategory,
      seriesById: seriesItemLookup(cols),
      seriesColumns: cols,
      at: Date.now(),
    };
    const full = seriesCatalogBundleFull(entry);
    expect(stableStringify(full)).toBe(stableStringify(seriesReference));

    const page = listSeriesItemsFromBundle(full, entry.seriesById, {
      categoryId: "all",
      limit: 50,
    });
    const refPage = listSeriesItemsFromBundle(
      seriesReference,
      seriesByIdFrom(seriesReference.streams as SeriesItem[]),
      { categoryId: "all", limit: 50 }
    );
    expect(stableStringify(page)).toBe(stableStringify(refPage));
  });

  it("live search + shelves materialize the same streams as the reference catalog", () => {
    const cols = buildXtreamLiveColumns(
      liveCategories,
      liveStreams,
      { "7": 1 },
      liveIndex
    );
    const materialized = materializeAllLiveStreams(cols);
    expect(stableStringify(materialized)).toBe(stableStringify(liveStreams));

    const bundle = {
      categories: liveCategories,
      streams: [],
      countByCategoryId: { "7": 1 },
      streamIdsByCategory: liveIndex,
    };
    const refBundle = {
      categories: liveCategories,
      streams: liveStreams,
      countByCategoryId: { "7": 1 },
      streamIdsByCategory: liveIndex,
    };
    const entry = {
      bundle,
      index: liveIndex,
      streamById: {
        get(id: number) {
          return materialized.find((s) => s.stream_id === id);
        },
      } as Map<number, LiveStream>,
      m3uColumns: null,
      xtreamLiveColumns: cols,
      at: 0,
    };
    const search = searchLiveCatalog(refBundle, liveIndex, entry, {
      q: "Parity",
      categoryId: "all",
    });
    expect(search.matches.map((m) => m.stream_id)).toEqual([501]);
  });
});

function vodStreamByIdFrom(streams: VodStream[]): Map<number, VodStream> {
  return new Map(streams.map((s) => [s.stream_id, s]));
}

function seriesByIdFrom(streams: SeriesItem[]): Map<number, SeriesItem> {
  return new Map(streams.map((s) => [s.series_id, s]));
}