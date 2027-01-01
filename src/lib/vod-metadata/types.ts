export type VodCatalogKind = "movie" | "series";

export type EnrichedEpisode = {
  season: number;
  episode: number;
  title: string;
  released?: string;
  thumbnail?: string;
  /** Approximate runtime in minutes when known (TMDB / catalog). */
  runtimeMinutes?: number;
};

export type VodCatalogMetadata = {
  kind: VodCatalogKind;
  matched: boolean;
  imdbId: string | null;
  tmdbId: string | null;
  name: string | null;
  year: string | null;
  poster: string | null;
  background: string | null;
  synopsis: string | null;
  rating: string | null;
  genres: string[];
  runtime?: string | null;
  episodes?: EnrichedEpisode[];
  /** Series-only: suggested next episode after resume target (if caller supplies position). */
  nextEpisode?: EnrichedEpisode | null;
  source: "cinemeta" | "tmdb" | "none";
};

export type VodMetadataLookup = {
  kind: VodCatalogKind;
  title: string;
  year?: string | null;
  imdbId?: string | null;
  tmdbId?: string | null;
  /** For next-episode hints on series pages. */
  resumeSeason?: number | null;
  resumeEpisode?: number | null;
};