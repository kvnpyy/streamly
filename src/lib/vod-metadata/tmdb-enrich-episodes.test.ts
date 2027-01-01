import { describe, expect, it } from "vitest";
import { mergeEpisodesTmdbRich } from "@/lib/vod-metadata/tmdb-enrich";

describe("mergeEpisodesTmdbRich", () => {
  it("fills overview and runtime from TMDB for Cinemeta episodes", () => {
    const merged = mergeEpisodesTmdbRich(
      [
        {
          season: 1,
          episode: 1,
          title: "Pilot",
          released: "2008-01-20",
        },
      ],
      [
        {
          season: 1,
          episode: 1,
          title: "Pilot",
          released: "2008-01-20",
          overview: "Where it begins.",
          runtimeMinutes: 58,
        },
      ]
    );
    expect(merged?.[0]?.overview).toBe("Where it begins.");
    expect(merged?.[0]?.runtimeMinutes).toBe(58);
  });
});