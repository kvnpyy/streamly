import { describe, expect, it } from "vitest";
import { airedEpisodes, isEpisodeAired } from "@/lib/vod-metadata/episode-aired";

const now = new Date("2026-12-31T15:00:00Z");

describe("isEpisodeAired", () => {
  it("drops a future air date", () => {
    expect(isEpisodeAired({ title: "Next", released: "2027-01-02" }, now)).toBe(false);
  });

  it("drops a missing air date", () => {
    expect(isEpisodeAired({ title: "Pilot" }, now)).toBe(false);
  });

  it("drops TBA when there is no air date", () => {
    expect(isEpisodeAired({ title: "TBA" }, now)).toBe(false);
  });

  it("counts the same day as aired", () => {
    expect(isEpisodeAired({ title: "Today", released: "2026-12-31" }, now)).toBe(true);
    expect(isEpisodeAired({ title: "Today", air_date: "2026-12-31T00:00:00.000Z" }, now)).toBe(true);
  });

  it("keeps only aired episodes for season counts", () => {
    const kept = airedEpisodes(
      [
        { title: "Aired", released: "2026-12-01", season: 1 },
        { title: "Future", released: "2027-02-01", season: 2 },
        { title: "TBA", season: 2 },
      ],
      now
    );
    expect(kept.map((ep) => ep.title)).toEqual(["Aired"]);
  });
});
