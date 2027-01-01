import { catalogSeriesStreamId } from "@/lib/catalog-sources-resume";
import type { PlayerSource } from "@/store/player";
import { usePrefs } from "@/store/preferences";

export type CatalogPlaybackRecentMeta = {
  imdbId: string;
  tmdbId?: string;
  season?: number;
  episode?: number;
};

export function catalogSourcesRecentMeta(
  source: PlayerSource
): CatalogPlaybackRecentMeta | null {
  const imdbId = source.catalogImdbId?.trim();
  if (!imdbId?.startsWith("tt")) return null;
  return {
    imdbId,
    tmdbId: source.tmdbId ?? source.catalogTmdbId,
    season: source.catalogSeason,
    episode: source.catalogEpisode,
  };
}

/** Record continue-watching entry for Sources catalog / embed playback. */
export function recordCatalogSourcesPlayback(source: PlayerSource): void {
  const meta = catalogSourcesRecentMeta(source);
  if (!meta) return;
  const streamId =
    source.kind === "series" && meta.season != null && meta.episode != null
      ? catalogSeriesStreamId(meta.season, meta.episode)
      : source.id;
  usePrefs.getState().addRecent({
    kind: source.kind === "series" ? "series" : "movie",
    id: streamId,
    name: source.title,
    icon: source.poster,
    meta: {
      imdbId: meta.imdbId,
      catalogPlaybackStarted: 1,
      ...(meta.tmdbId ? { tmdbId: meta.tmdbId } : {}),
      ...(meta.season != null ? { season: meta.season } : {}),
      ...(meta.episode != null ? { episode: meta.episode } : {}),
    },
  });
}