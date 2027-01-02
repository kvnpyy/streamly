import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  m3uEntryLooksLikeVod,
  parseM3uPlaylistStream,
} from "@/lib/m3u-playlist-parse";

function streamFromLines(lines: string[]): Readable {
  return Readable.from(lines.join("\n"));
}

describe("parseM3uPlaylistStream", () => {
  it("parses EXTINF metadata and groups", async () => {
    const body = streamFromLines([
      "#EXTM3U",
      '#EXTINF:-1 tvg-id="ch1" tvg-logo="http://example.test/logo.png" group-title="News",Channel One',
      "http://streams.example.test/live/one.m3u8",
      '#EXTINF:-1 group-title="Sports",Sports HD',
      "http://streams.example.test/live/sports.ts",
    ]);
    const { channels, stats } = await parseM3uPlaylistStream(body);
    expect(stats.liveCount).toBe(2);
    expect(channels[0]).toMatchObject({
      name: "Channel One",
      groupTitle: "News",
      tvgId: "ch1",
      tvgLogo: "http://example.test/logo.png",
      streamUrl: "http://streams.example.test/live/one.m3u8",
    });
    expect(channels[1].groupTitle).toBe("Sports");
  });

  it("skips VOD-looking entries", async () => {
    const body = streamFromLines([
      "#EXTM3U",
      "#EXTINF:-1 group-title=\"Movies\",Action flick",
      "http://vod.example.test/movie/12345.mp4",
      "#EXTINF:-1 group-title=\"Live\",News",
      "http://live.example.test/news.m3u8",
    ]);
    const { channels, stats } = await parseM3uPlaylistStream(body);
    expect(stats.vodSkipped).toBe(1);
    expect(stats.liveCount).toBe(1);
    expect(channels).toHaveLength(1);
    expect(channels[0].name).toBe("News");
  });
});

describe("m3uEntryLooksLikeVod", () => {
  it("detects movie paths and file extensions", () => {
    expect(m3uEntryLooksLikeVod("http://host/movie/1.mkv")).toBe(true);
    expect(m3uEntryLooksLikeVod("http://host/live/stream.m3u8")).toBe(false);
  });
});