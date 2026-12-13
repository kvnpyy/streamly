import { describe, expect, it } from "vitest";
import {
  findNowPlayingListing,
  pickHeaderNowListing,
  nowPlayingTitleFromListings,
} from "./epg-text";

const NOW = 1_797_130_000;

const timed = (
  title: string,
  start: number,
  end: number,
  now_playing?: number
) => ({
  title,
  start_timestamp: String(start),
  stop_timestamp: String(end),
  ...(now_playing === undefined ? {} : { now_playing }),
});

describe("findNowPlayingListing", () => {
  it("returns the listing whose times cover now", () => {
    const list = [
      timed("Earlier", NOW - 7200, NOW - 3600),
      timed("On now", NOW - 600, NOW + 600),
      timed("Later", NOW + 600, NOW + 3600),
    ];
    expect(findNowPlayingListing(list, NOW)?.title).toBe("On now");
  });

  it("prefers time coverage over a now_playing flag on another listing", () => {
    const list = [
      timed("Flagged but ended", NOW - 7200, NOW - 3600, 1),
      timed("On now", NOW - 600, NOW + 600, 0),
    ];
    expect(findNowPlayingListing(list, NOW)?.title).toBe("On now");
  });

  it("ignores the now_playing flag when times are parseable and nothing covers now", () => {
    const list = [
      timed("Live: UFC 335", NOW - 90000, NOW - 86400, 1),
      timed("Tomorrow", NOW + 3600, NOW + 7200),
    ];
    expect(findNowPlayingListing(list, NOW)).toBeUndefined();
  });

  it("trusts the now_playing flag only when no times are parseable", () => {
    const list = [
      { title: "First", now_playing: 0 },
      { title: "Flagged", now_playing: 1 },
    ];
    expect(findNowPlayingListing(list, NOW)?.title).toBe("Flagged");
  });

  it("returns undefined for empty input", () => {
    expect(findNowPlayingListing([], NOW)).toBeUndefined();
    expect(findNowPlayingListing(undefined, NOW)).toBeUndefined();
  });
});

describe("nowPlayingTitleFromListings", () => {
  it("does not fall back to a flagged listing when parseable times disagree", () => {
    const list = [
      timed("Stale flagged", NOW - 90000, NOW - 86400, 1),
      timed("Upcoming", NOW + 60, NOW + 3600),
    ];
    expect(nowPlayingTitleFromListings(list, NOW)).toBeUndefined();
  });

  it("still uses the flag when times are missing", () => {
    const list = [
      { title: "A" },
      { title: "B", now_playing: 1 },
    ];
    expect(nowPlayingTitleFromListings(list, NOW)).toBe("B");
  });

  it("returns the covering title", () => {
    const list = [timed("On now", NOW - 10, NOW + 10)];
    expect(nowPlayingTitleFromListings(list, NOW)).toBe("On now");
  });
});

describe("pickHeaderNowListing (player header)", () => {
  it("shows no Now when times are parseable and nothing covers now", () => {
    const list = [
      timed("Live: UFC 335", NOW - 90000, NOW - 86400, 1),
      timed("Upcoming", NOW + 600, NOW + 3600),
    ];
    expect(pickHeaderNowListing(list, NOW)).toBeUndefined();
  });

  it("keeps the first-listing fallback only when times cannot be parsed", () => {
    const list = [{ title: "First" }, { title: "Second" }];
    expect(pickHeaderNowListing(list, NOW)?.title).toBe("First");
  });

  it("returns the covering listing", () => {
    const list = [
      timed("First", NOW - 7200, NOW - 3600),
      timed("On now", NOW - 60, NOW + 60),
    ];
    expect(pickHeaderNowListing(list, NOW)?.title).toBe("On now");
  });
});
