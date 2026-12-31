import { describe, expect, it } from "vitest";
import { cinemetaMetaToCatalog } from "@/lib/vod-metadata/cinemeta";
import { fillEmbedPlayerTemplate } from "@/lib/stream-sources/embed-template";

describe("cinemeta ids for embed templates", () => {
  it("exposes Cinemeta moviedb_id as tmdbId so {tmdbId} embed templates fill", () => {
    const movie = cinemetaMetaToCatalog("movie", {
      id: "tt0137523",
      moviedb_id: 550,
      name: "Fight Club",
    } as Parameters<typeof cinemetaMetaToCatalog>[1]);
    expect(movie?.tmdbId).toBe("550");
    expect(
      fillEmbedPlayerTemplate("https://media.example.test/embed/movie/{tmdbId}", {
        imdbId: "tt0137523",
        tmdbId: movie?.tmdbId,
      })
    ).toBe("https://media.example.test/embed/movie/550");
  });

  it("maps Cinemeta episode names so series episodes are listed", () => {
    const series = cinemetaMetaToCatalog("series", {
      id: "tt0903747",
      moviedb_id: 1396,
      name: "Breaking Bad",
      videos: [{ season: 1, episode: 1, name: "Pilot" }],
    } as Parameters<typeof cinemetaMetaToCatalog>[1]);
    expect(series?.tmdbId).toBe("1396");
    expect(series?.episodes).toEqual([
      expect.objectContaining({ season: 1, episode: 1, title: "Pilot" }),
    ]);
  });
});
