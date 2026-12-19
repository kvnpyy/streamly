import { describe, expect, it } from "vitest";
import {
  dropEndedSnapshots,
  filterTrendingEpgHints,
  filterTrendingStreams,
  mergeEpgHintsIntoSnapshots,
  trendingResponseCacheKeySuffix,
} from "@/lib/discovery/trending-on-tv-filters";
import type { LiveStream } from "@/lib/xtream-types";

function stream(id: number, cat: string, name: string): LiveStream {
  return {
    num: id,
    stream_id: id,
    name,
    stream_type: "live",
    stream_icon: "",
    epg_channel_id: "",
    added: "",
    category_id: cat,
    custom_sid: "",
    tv_archive: 0,
    direct_source: "",
    tv_archive_duration: 0,
  };
}

const categories = [
  { category_id: "10", category_name: "US Entertainment" },
  { category_id: "99", category_name: "XXX Adult" },
];

describe("trending scope filters", () => {
  it("drops hidden categories from stream candidates", () => {
    const rows = [
      stream(1, "10", "CNN HD"),
      stream(2, "20", "Other HD"),
    ];
    const scoped = filterTrendingStreams(rows, categories, {
      allowedCategoryIds: new Set(["10"]),
      hideAdult: false,
      parentalUnlocked: false,
    });
    expect(scoped.map((s) => s.stream_id)).toEqual([1]);
  });

  it("excludes adult category channels when safe mode is on", () => {
    const rows = [stream(1, "99", "Adult channel"), stream(2, "10", "PBS HD")];
    const scoped = filterTrendingStreams(rows, categories, {
      hideAdult: true,
      parentalUnlocked: false,
    });
    expect(scoped.map((s) => s.stream_id)).toEqual([2]);
  });

  it("filters browser hints by visibility, adult, and programme end", () => {
    const nowMs = 1_700_000_000_000;
    const nowSec = Math.floor(nowMs / 1000);
    const byId = new Map<number, LiveStream>([
      [1, stream(1, "10", "CNN")],
      [2, stream(2, "20", "Hidden cat")],
      [3, stream(3, "99", "Adult")],
    ]);
    const hints = filterTrendingEpgHints(
      [
        { streamId: 1, title: "Show A", endSec: nowSec + 120 },
        { streamId: 2, title: "Hidden", endSec: nowSec + 120 },
        { streamId: 3, title: "Adult show", endSec: nowSec + 120 },
        { streamId: 1, title: "Ended", endSec: nowSec - 10 },
      ],
      byId,
      categories,
      {
        allowedCategoryIds: new Set(["10"]),
        hideAdult: true,
        parentalUnlocked: false,
      },
      nowMs
    );
    expect(hints).toEqual([{ streamId: 1, title: "Show A", endSec: nowSec + 120 }]);
  });

  it("varies shelf cache key with visibility and safe mode", () => {
    const a = trendingResponseCacheKeySuffix({
      allowedCategoryIds: new Set(["1", "2"]),
      hideAdult: true,
      parentalUnlocked: false,
    });
    const b = trendingResponseCacheKeySuffix({
      allowedCategoryIds: new Set(["1", "3"]),
      hideAdult: true,
      parentalUnlocked: false,
    });
    const c = trendingResponseCacheKeySuffix({
      allowedCategoryIds: new Set(["1", "2"]),
      hideAdult: false,
      parentalUnlocked: false,
    });
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
  });
});

describe("ended programme snapshots", () => {
  it("drops snapshots whose listing already ended", () => {
    const nowSec = 5_000;
    const snaps = new Map([
      [1, { nowTitle: "Still on", nowEndSec: nowSec + 60 }],
      [2, { nowTitle: "Finished", nowEndSec: nowSec - 1 }],
    ]);
    dropEndedSnapshots(snaps, nowSec);
    expect([...snaps.keys()]).toEqual([1]);
    mergeEpgHintsIntoSnapshots(
      snaps,
      [{ streamId: 3, title: "Past hint", endSec: nowSec - 5 }],
      nowSec * 1000
    );
    expect([...snaps.keys()]).toEqual([1]);
  });
});