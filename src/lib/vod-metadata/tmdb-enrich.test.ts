import { describe, expect, it } from "vitest";
import { mergeMetadataTmdbPrimary } from "./tmdb-enrich";
import type { VodCatalogMetadata } from "./types";

function meta(
  partial: Partial<VodCatalogMetadata> & { matched: boolean }
): VodCatalogMetadata {
  return {
    kind: "movie",
    imdbId: null,
    tmdbId: null,
    name: null,
    year: null,
    poster: null,
    background: null,
    synopsis: null,
    rating: null,
    genres: [],
    source: "none",
    ...partial,
  };
}

describe("mergeMetadataTmdbPrimary", () => {
  it("prefers TMDB poster, backdrop and synopsis over Cinemeta", () => {
    const tmdb = meta({
      matched: true,
      source: "tmdb",
      poster: "https://image.tmdb.org/t/p/w342/tmdb-poster.jpg",
      background: "https://image.tmdb.org/t/p/w780/tmdb-bg.jpg",
      synopsis: "TMDB plot",
      rating: "8.2",
      genres: ["Action"],
    });
    const cinemeta = meta({
      matched: true,
      source: "cinemeta",
      poster: "https://cinemeta/poster.jpg",
      background: "https://cinemeta/bg.jpg",
      synopsis: "Cinemeta plot",
      rating: "7.0",
      genres: ["Drama"],
    });
    const merged = mergeMetadataTmdbPrimary(tmdb, cinemeta);
    expect(merged.poster).toBe(tmdb.poster);
    expect(merged.background).toBe(tmdb.background);
    expect(merged.synopsis).toBe("TMDB plot");
    expect(merged.genres).toEqual(["Action"]);
    expect(merged.source).toBe("tmdb");
  });

  it("keeps Cinemeta episode list when TMDB has none", () => {
    const episodes = [
      { season: 1, episode: 1, title: "Pilot" },
    ] as VodCatalogMetadata["episodes"];
    const tmdb = meta({ matched: true, source: "tmdb", episodes: [] });
    const cinemeta = meta({
      matched: true,
      source: "cinemeta",
      episodes,
    });
    const merged = mergeMetadataTmdbPrimary(tmdb, cinemeta);
    expect(merged.episodes).toEqual(episodes);
  });
});