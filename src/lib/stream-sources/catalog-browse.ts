import "server-only";

import { loadTmdbTrendingForRegion } from "@/lib/discovery/tmdb-trending-load";
import { extractYear } from "@/lib/discovery/normalize-title";
import type { TmdbTrendingItem } from "@/lib/discovery/types";
import { fetchCinemetaCatalog, searchCinemeta } from "@/lib/vod-metadata/cinemeta";
import { normalizeImdbId } from "@/lib/vod-metadata/match-id";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { genreShelfCatalogSlug } from "@/lib/stream-sources/genre-shelf-catalog";

const MOVIE_GENRES = [
  "Action",
  "Adventure",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Fantasy",
  "Horror",
  "Mystery",
  "Romance",
  "Sci-Fi",
  "Thriller",
] as const;

const SERIES_GENRES = [
  "Action",
  "Animation",
  "Comedy",
  "Crime",
  "Documentary",
  "Drama",
  "Family",
  "Mystery",
  "Sci-Fi",
] as const;

export function catalogSourcesGenres(kind: VodCatalogKind): string[] {
  return kind === "movie" ? [...MOVIE_GENRES] : [...SERIES_GENRES];
}

function mapMetaRows(
  metas: Array<{
    id?: string;
    name?: string;
    year?: string;
    releaseInfo?: string;
    poster?: string;
    imdbRating?: string;
  }>
): CatalogSourcesBrowseItem[] {
  const out: CatalogSourcesBrowseItem[] = [];
  const seen = new Set<string>();
  for (const m of metas) {
    const imdbId = normalizeImdbId(m.id ?? "");
    if (!imdbId || !m.name || seen.has(imdbId)) continue;
    seen.add(imdbId);
    out.push({
      imdbId,
      title: m.name.trim(),
      year: extractYear(m.year) ?? extractYear(m.releaseInfo) ?? undefined,
      poster: m.poster?.trim() || undefined,
      rating: m.imdbRating?.trim() || undefined,
    });
  }
  return out;
}

async function tmdbRowsToImdbItems(
  kind: VodCatalogKind,
  rows: TmdbTrendingItem[],
  limit: number
): Promise<CatalogSourcesBrowseItem[]> {
  const token = process.env.TMDB_API_TOKEN?.trim();
  const out: CatalogSourcesBrowseItem[] = [];
  for (const row of rows.slice(0, limit)) {
    let imdbId: string | null = null;
    if (token) {
      const path =
        kind === "movie" ? `/movie/${row.tmdbId}` : `/tv/${row.tmdbId}`;
      const res = await fetch(
        `https://api.themoviedb.org/3${path}?append_to_response=external_ids`,
        { headers: { Authorization: `Bearer ${token}` }, next: { revalidate: 86400 } }
      );
      if (res.ok) {
        const data = (await res.json()) as {
          poster_path?: string;
          vote_average?: number;
          external_ids?: { imdb_id?: string };
        };
        imdbId = normalizeImdbId(data.external_ids?.imdb_id ?? "");
        if (imdbId) {
          out.push({
            imdbId,
            title: row.title,
            year: row.year,
            poster: data.poster_path
              ? `https://image.tmdb.org/t/p/w342${data.poster_path}`
              : undefined,
            rating:
              data.vote_average != null && data.vote_average > 0
                ? String(data.vote_average.toFixed(1))
                : undefined,
          });
          continue;
        }
      }
    }
    const searched = await searchCinemeta(kind, row.title);
    const hit = searched.find((h) => h.id) ?? searched[0];
    imdbId = normalizeImdbId(hit?.id ?? "");
    if (!imdbId) continue;
    out.push({
      imdbId,
      title: row.title,
      year: row.year,
    });
  }
  return out;
}

export type CatalogSourcesShelvesResponse = {
  trending: CatalogSourcesBrowseItem[];
  top: CatalogSourcesBrowseItem[];
  genreShelves: Array<{ genre: string; items: CatalogSourcesBrowseItem[] }>;
};

export async function buildCatalogSourcesShelves(
  kind: VodCatalogKind,
  region = "US"
): Promise<CatalogSourcesShelvesResponse> {
  const catalogKind = kind;
  const [tmdb, topMetas] = await Promise.all([
    loadTmdbTrendingForRegion(region),
    fetchCinemetaCatalog(catalogKind, "top"),
  ]);
  const trendingRows =
    kind === "movie" ? tmdb.movieTrending : tmdb.tvTrending;
  const trending = await tmdbRowsToImdbItems(kind, trendingRows, 24);
  const top = mapMetaRows(topMetas).slice(0, 24);
  const genres = catalogSourcesGenres(kind).slice(0, 6);
  const genreShelves = await Promise.all(
    genres.map(async (genre) => {
      const metas = await fetchCinemetaCatalog(
        catalogKind,
        genreShelfCatalogSlug(genre)
      );
      return { genre, items: mapMetaRows(metas).slice(0, 18) };
    })
  );
  return { trending, top, genreShelves };
}

export async function searchCatalogSources(
  kind: VodCatalogKind,
  query: string,
  limit = 48
): Promise<CatalogSourcesBrowseItem[]> {
  const hits = await searchCinemeta(kind, query);
  return mapMetaRows(hits).slice(0, limit);
}