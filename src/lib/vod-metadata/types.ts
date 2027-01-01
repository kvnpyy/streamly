export type VodCatalogKind = "movie" | "series";

export type EnrichedEpisode = {
  season: number;
  episode: number;
  title: string;
  released?: string;
  thumbnail?: string;
  overview?: string;
  /** Approximate runtime in minutes when known (TMDB / catalog). */
  runtimeMinutes?: number;
};

export type CatalogSimilarItem = {
  imdbId: string;
  title: string;
  year?: string | null;
  poster?: string | null;
  rating?: string | null;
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
  logo?: string | null;
  director?: string | null;
  creators?: string[];
  trailerYoutubeKey?: string | null;
  similar?: CatalogSimilarItem[];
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