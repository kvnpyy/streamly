import { describe, expect, it, beforeEach } from "vitest";
import {
  catalogSourcesRecentMeta,
  recordCatalogSourcesPlayback,
} from "@/lib/catalog-sources-playback-recent";
import { usePrefs } from "@/store/preferences";
import type { PlayerSource } from "@/store/player";

describe("recordCatalogSourcesPlayback", () => {
  beforeEach(() => {
    usePrefs.setState({ recents: [] });
  });

  it("writes recents with imdb and tmdb meta for embed movie playback", () => {
    const source: PlayerSource = {
      kind: "movie",
      id: 550,
      title: "Fight Club",
      url: "https://embed.example/v/1",
      embedPlayback: true,
      catalogImdbId: "tt0137523",
      catalogTmdbId: "550",
      tmdbId: "550",
    };
    expect(catalogSourcesRecentMeta(source)?.imdbId).toBe("tt0137523");
    recordCatalogSourcesPlayback(source);
    const recent = usePrefs.getState().recents[0];
    expect(recent?.meta).toMatchObject({
      imdbId: "tt0137523",
      tmdbId: "550",
      catalogPlaybackStarted: 1,
    });
  });

  it("includes season and episode for series embed playback", () => {
    const source: PlayerSource = {
      kind: "series",
      id: 1396,
      streamId: 1001,
      title: "Episode",
      url: "https://embed.example/v/2",
      embedPlayback: true,
      catalogImdbId: "tt0944947",
      catalogTmdbId: "1396",
      catalogSeason: 1,
      catalogEpisode: 1,
    };
    recordCatalogSourcesPlayback(source);
    expect(usePrefs.getState().recents[0]?.meta).toMatchObject({
      imdbId: "tt0944947",
      season: 1,
      episode: 1,
    });
  });
});