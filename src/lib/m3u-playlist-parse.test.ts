import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  materializeM3uLiveStream,
  m3uCatalogStreamCount,
  lookupM3uStreamIdsForCategory,
} from "@/lib/m3u-compact-catalog";
import {
  buildM3uLiveCatalogFromStream,
  m3uEntryLooksLikeVod,
} from "@/lib/m3u-playlist-parse";

function streamFromLines(lines: string[]): Readable {
  return Readable.from(lines.join("\n"));
}

describe("buildM3uLiveCatalogFromStream", () => {
  it("parses EXTINF metadata and groups", async () => {
    const body = streamFromLines([
      "#EXTM3U",
      '#EXTINF:-1 tvg-id="ch1" tvg-logo="http://example.test/logo.png" group-title="News",Channel One',
      "http://streams.example.test/live/one.m3u8",
      '#EXTINF:-1 group-title="Sports",Sports HD',
      "http://streams.example.test/live/sports.ts",
    ]);
    const { columns, stats } = await buildM3uLiveCatalogFromStream(body);
    expect(stats.liveCount).toBe(2);
    const s0 = materializeM3uLiveStream(columns, 1);
    expect(s0).toMatchObject({
      name: "Channel One",
      stream_id: 1,
      stream_icon: "http://example.test/logo.png",
      direct_source: "http://streams.example.test/live/one.m3u8",
    });
    expect(columns.categories.map((c) => c.category_name).sort()).toEqual([
      "News",
      "Sports",
    ]);
    const newsId = String(columns.categories.find((c) => c.category_name === "News")!.category_id);
    expect(lookupM3uStreamIdsForCategory(columns, newsId)).toEqual([1]);
    expect(lookupM3uStreamIdsForCategory(columns, "missing")).toEqual([]);
  });

  it("skips VOD-looking entries", async () => {
    const body = streamFromLines([
      "#EXTM3U",
      "#EXTINF:-1 group-title=\"Movies\",Action flick",
      "http://vod.example.test/movie/12345.mp4",
      "#EXTINF:-1 group-title=\"Live\",News",
      "http://live.example.test/news.m3u8",
    ]);
    const { columns, stats } = await buildM3uLiveCatalogFromStream(body);
    expect(stats.vodSkipped).toBe(1);
    expect(stats.liveCount).toBe(1);
    expect(m3uCatalogStreamCount(columns)).toBe(1);
    expect(materializeM3uLiveStream(columns, 1)?.name).toBe("News");
  });
});

describe("m3uEntryLooksLikeVod", () => {
  it("detects movie paths and file extensions", () => {
    expect(m3uEntryLooksLikeVod("http://host/movie/1.mkv")).toBe(true);
    expect(m3uEntryLooksLikeVod("http://host/live/stream.m3u8")).toBe(false);
  });
});