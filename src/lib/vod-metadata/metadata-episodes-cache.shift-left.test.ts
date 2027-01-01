import { describe, expect, it } from "vitest";
import {
  CINEMETA_MAPPING_FIXED_AT_MS,
  metadataEpisodesMissingTmdbFields,
} from "@/lib/vod-metadata/cache";

describe("metadata episode cache shift-left", () => {
  it("re-resolves when cached episodes lack overview or runtime", () => {
    expect(
      metadataEpisodesMissingTmdbFields({
        kind: "series",
        matched: true,
        imdbId: "tt1",
        name: "Show",
        episodes: [
          { season: 1, episode: 1, name: "Pilot", overview: "", runtimeMinutes: 0 },
        ],
      } as never)
    ).toBe(true);
    expect(
      metadataEpisodesMissingTmdbFields({
        kind: "series",
        matched: true,
        imdbId: "tt1",
        name: "Show",
        episodes: [
          {
            season: 1,
            episode: 1,
            name: "Pilot",
            overview: "Synopsis",
            runtimeMinutes: 48,
          },
        ],
      } as never)
    ).toBe(false);
  });

  it("bumps cinemeta mapping cutoff for TMDB episode merge", () => {
    expect(CINEMETA_MAPPING_FIXED_AT_MS).toBeGreaterThanOrEqual(
      Date.UTC(2027, 0, 1, 0, 0)
    );
  });
});