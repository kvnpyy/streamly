import { describe, expect, it } from "vitest";
import {
  assembleTrendingOnTvShelf,
  buildEpgPopularOnTvFallback,
  countTmdbTrendingOnTvMatches,
  isTmdbTrendingOnTvEntry,
  LIVE_TRENDING_MIN_ITEMS,
} from "@/lib/discovery/live-trending-on-tv";
import type { StreamEpgSnapshot } from "@/lib/discovery/live-epg";
import type { TmdbTrendingItem } from "@/lib/discovery/types";
import type { LiveStream } from "@/lib/xtream-types";

function stream(id: number, name: string): LiveStream {
  return {
    num: id,
    stream_id: id,
    name,
    stream_type: "live",
    stream_icon: "",
    epg_channel_id: "",
    added: "",
    category_id: "1",
    custom_sid: "",
    tv_archive: 0,
    direct_source: "",
    tv_archive_duration: 0,
  };
}

describe("assembleTrendingOnTvShelf", () => {
  const trending: TmdbTrendingItem[] = [
    { tmdbId: 1, title: "Dune: Part Two", popularity: 200 },
    { tmdbId: 2, title: "Shogun", popularity: 150 },
    { tmdbId: 3, title: "The Bear", popularity: 120 },
    { tmdbId: 4, title: "90 Day Fiancé", popularity: 90 },
  ];

  it("prefers TMDB matches even when many EPG-only titles are available", () => {
    const channels = new Map<number, LiveStream>();
    const snapshots = new Map<number, StreamEpgSnapshot>();
    const ids: number[] = [];
    for (let i = 0; i < 6; i++) {
      ids.push(i + 1);
      channels.set(i + 1, stream(i + 1, `Net ${i}`));
      snapshots.set(i + 1, { nowTitle: `Generic reality show ${i + 1}` });
    }
    snapshots.set(1, { nowTitle: "90 Day Fiance: Happily Ever After" });
    snapshots.set(2, { nowTitle: "Dune Part Two (2024)" });
    snapshots.set(3, { nowTitle: "Shogun — Episode 5" });
    snapshots.set(4, { nowTitle: "The Bear: Kids' Menu" });

    const items = assembleTrendingOnTvShelf(
      ids,
      channels,
      snapshots,
      trending,
      new Set(),
      new Set()
    );

    expect(countTmdbTrendingOnTvMatches(items)).toBeGreaterThanOrEqual(
      LIVE_TRENDING_MIN_ITEMS
    );
    expect(items.some((e) => e.detail?.includes("Dune") || e.detail?.includes("Shogun"))).toBe(true);
    expect(
      items.filter((e) => isTmdbTrendingOnTvEntry(e)).every((e) =>
        e.detail?.startsWith("Trending:")
      )
    ).toBe(true);
  });

  it("uses on-air fallback without TMDB labels when matches are below minimum", () => {
    const channels = new Map<number, LiveStream>([
      [1, stream(1, "A&E HD")],
      [2, stream(2, "GAC HD")],
      [3, stream(3, "Magnolia HD")],
    ]);
    const snapshots = new Map<number, StreamEpgSnapshot>([
      [1, { nowTitle: "The First 48" }],
      [2, { nowTitle: "Country romance" }],
      [3, { nowTitle: "Fixer Upper" }],
    ]);

    const items = assembleTrendingOnTvShelf(
      [1, 2, 3],
      channels,
      snapshots,
      [],
      new Set(),
      new Set()
    );

    expect(items.length).toBeGreaterThanOrEqual(LIVE_TRENDING_MIN_ITEMS);
    expect(countTmdbTrendingOnTvMatches(items)).toBe(0);
    expect(items.every((e) => !e.detail?.startsWith("Trending:"))).toBe(true);
    expect(buildEpgPopularOnTvFallback([1, 2, 3], channels, snapshots, new Set(), new Set()).length).toBeGreaterThan(0);
  });
});