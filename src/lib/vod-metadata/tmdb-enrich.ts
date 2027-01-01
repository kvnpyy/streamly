import { extractYear, normalizeDiscoveryTitle } from "@/lib/discovery/normalize-title";
import { titleSimilarity } from "@/lib/vod-metadata/title-similarity";
import type {
  EnrichedEpisode,
  VodCatalogKind,
  VodCatalogMetadata,
} from "@/lib/vod-metadata/types";
import { normalizeImdbId, normalizeTmdbId } from "@/lib/vod-metadata/match-id";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p";

const MATCH_THRESHOLD = 0.72;

type TmdbSearchRow = {
  id?: number;
  title?: string;
  name?: string;
  original_title?: string;
  original_name?: string;
  release_date?: string;
  first_air_date?: string;
  poster_path?: string | null;
  backdrop_path?: string | null;
  overview?: string;
  vote_average?: number;
  genre_ids?: number[];
};

async function tmdbFetch(path: string, token: string, signal?: AbortSignal) {
  return fetch(`${TMDB_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
    next: { revalidate: 86400 },
  });
}

function posterUrl(path: string | null | undefined, size: "w342" | "w780"): string | null {
  if (!path?.trim()) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

function pickSearchRow(
  kind: VodCatalogKind,
  title: string,
  year: string | null | undefined,
  rows: TmdbSearchRow[]
): TmdbSearchRow | null {
  const wantYear = extractYear(year) ?? extractYear(title);
  const normalized = normalizeDiscoveryTitle(title);
  let best: { row: TmdbSearchRow; score: number } | null = null;
  for (const row of rows) {
    const names = [
      row.title,
      row.name,
      row.original_title,
      row.original_name,
    ]
      .map((n) => (n || "").trim())
      .filter(Boolean);
    for (const name of names) {
      const sim = titleSimilarity(normalized, normalizeDiscoveryTitle(name));
      const rowYear =
        extractYear(row.release_date) ?? extractYear(row.first_air_date);
      let score = sim;
      if (wantYear && rowYear) {
        if (wantYear === rowYear) score += 0.12;
        else score -= 0.35;
      }
      if (!best || score > best.score) best = { row, score };
    }
  }
  if (!best || best.score < MATCH_THRESHOLD) return null;
  return best.row;
}

async function loadTvEpisodes(
  tvId: number,
  token: string,
  signal?: AbortSignal
): Promise<EnrichedEpisode[]> {
  const detailRes = await tmdbFetch(`/tv/${tvId}?append_to_response=external_ids`, token, signal);
  if (!detailRes.ok) return [];
  const detail = (await detailRes.json()) as {
    number_of_seasons?: number;
    external_ids?: { imdb_id?: string };
  };
  const seasons = Math.min(Math.max(detail.number_of_seasons ?? 0, 0), 40);
  const out: EnrichedEpisode[] = [];
  for (let s = 1; s <= seasons; s++) {
    const res = await tmdbFetch(`/tv/${tvId}/season/${s}`, token, signal);
    if (!res.ok) continue;
    const body = (await res.json()) as {
      episodes?: Array<{
        episode_number?: number;
        name?: string;
        air_date?: string;
        still_path?: string | null;
        overview?: string;
        runtime?: number;
      }>;
    };
    for (const ep of body.episodes ?? []) {
      const num = ep.episode_number;
      const name = ep.name?.trim();
      if (num == null || !name) continue;
      const runtimeMinutes =
        ep.runtime != null && ep.runtime > 0 ? ep.runtime : undefined;
      out.push({
        season: s,
        episode: Math.floor(num),
        title: name.slice(0, 200),
        released: ep.air_date?.trim() || undefined,
        thumbnail: posterUrl(ep.still_path, "w342") ?? undefined,
        overview: ep.overview?.trim() || undefined,
        runtimeMinutes,
      });
    }
  }
  return out;
}

export async function resolveTmdbMetadata(
  kind: VodCatalogKind,
  lookup: {
    title: string;
    year?: string | null;
    tmdbId?: string | null;
    imdbId?: string | null;
  },
  token: string,
  signal?: AbortSignal
): Promise<VodCatalogMetadata | null> {
  let movieOrTvId: number | null = null;
  const tmdbParam = normalizeTmdbId(lookup.tmdbId);
  if (tmdbParam) movieOrTvId = Number(tmdbParam);

  const imdb = normalizeImdbId(lookup.imdbId);
  if (movieOrTvId == null && imdb) {
    const findRes = await tmdbFetch(
      `/find/${encodeURIComponent(imdb)}?external_source=imdb_id`,
      token,
      signal
    );
    if (findRes.ok) {
      const found = (await findRes.json()) as {
        movie_results?: Array<{ id?: number }>;
        tv_results?: Array<{ id?: number }>;
      };
      const list = kind === "movie" ? found.movie_results : found.tv_results;
      const id = list?.[0]?.id;
      if (id) movieOrTvId = id;
    }
  }

  if (movieOrTvId == null && lookup.title.trim()) {
    const path =
      kind === "movie"
        ? `/search/movie?query=${encodeURIComponent(lookup.title.trim())}&include_adult=false&page=1`
        : `/search/tv?query=${encodeURIComponent(lookup.title.trim())}&include_adult=false&page=1`;
    const res = await tmdbFetch(path, token, signal);
    if (res.ok) {
      const body = (await res.json()) as {
        results?: TmdbSearchRow[];
      };
      const pick = pickSearchRow(
        kind,
        lookup.title,
        lookup.year,
        body.results ?? []
      );
      if (pick?.id) movieOrTvId = pick.id;
    }
  }

  if (movieOrTvId == null) return null;

  if (kind === "movie") {
    const res = await tmdbFetch(`/movie/${movieOrTvId}?append_to_response=external_ids`, token, signal);
    if (!res.ok) return null;
    const m = (await res.json()) as {
      title?: string;
      release_date?: string;
      poster_path?: string | null;
      backdrop_path?: string | null;
      overview?: string;
      vote_average?: number;
      runtime?: number;
      genres?: Array<{ name?: string }>;
      external_ids?: { imdb_id?: string };
    };
    const year = extractYear(m.release_date) ?? extractYear(lookup.year) ?? null;
    return {
      kind: "movie",
      matched: true,
      imdbId: normalizeImdbId(m.external_ids?.imdb_id),
      tmdbId: String(movieOrTvId),
      name: m.title?.trim() || lookup.title.trim(),
      year,
      poster: posterUrl(m.poster_path, "w342"),
      background: posterUrl(m.backdrop_path, "w780"),
      synopsis: m.overview?.trim() || null,
      rating:
        m.vote_average != null && m.vote_average > 0
          ? m.vote_average.toFixed(1)
          : null,
      genres: (m.genres ?? []).map((g) => g.name?.trim() || "").filter(Boolean),
      runtime:
        m.runtime != null && m.runtime > 0 ? `${m.runtime} min` : null,
      source: "tmdb",
    };
  }

  const res = await tmdbFetch(`/tv/${movieOrTvId}?append_to_response=external_ids`, token, signal);
  if (!res.ok) return null;
  const t = (await res.json()) as {
    name?: string;
    first_air_date?: string;
    poster_path?: string | null;
    backdrop_path?: string | null;
    overview?: string;
    vote_average?: number;
    genres?: Array<{ name?: string }>;
    external_ids?: { imdb_id?: string };
  };
  const episodes = await loadTvEpisodes(movieOrTvId, token, signal);
  const year = extractYear(t.first_air_date) ?? extractYear(lookup.year) ?? null;
  return {
    kind: "series",
    matched: true,
    imdbId: normalizeImdbId(t.external_ids?.imdb_id),
    tmdbId: String(movieOrTvId),
    name: t.name?.trim() || lookup.title.trim(),
    year,
    poster: posterUrl(t.poster_path, "w342"),
    background: posterUrl(t.backdrop_path, "w780"),
    synopsis: t.overview?.trim() || null,
    rating:
      t.vote_average != null && t.vote_average > 0
        ? t.vote_average.toFixed(1)
        : null,
    genres: (t.genres ?? []).map((g) => g.name?.trim() || "").filter(Boolean),
    episodes,
    nextEpisode: null,
    source: "tmdb",
  };
}

export function mergeMetadata(
  base: VodCatalogMetadata,
  extra: VodCatalogMetadata | null
): VodCatalogMetadata {
  if (!extra?.matched) return base;
  return {
    ...base,
    matched: true,
    imdbId: base.imdbId || extra.imdbId,
    tmdbId: base.tmdbId || extra.tmdbId,
    name: extra.name || base.name,
    year: extra.year || base.year,
    poster: extra.poster || base.poster,
    background: extra.background || base.background,
    synopsis: extra.synopsis || base.synopsis,
    rating: extra.rating || base.rating,
    genres: extra.genres.length ? extra.genres : base.genres,
    runtime: extra.runtime || base.runtime,
    episodes: extra.episodes?.length ? extra.episodes : base.episodes,
    source: extra.source !== "none" ? extra.source : base.source,
  };
}

export function mergeEpisodesTmdbRich(
  cinemetaEps: EnrichedEpisode[] | undefined,
  tmdbEps: EnrichedEpisode[] | undefined
): EnrichedEpisode[] | undefined {
  const tmdb = tmdbEps ?? [];
  const cine = cinemetaEps ?? [];
  if (tmdb.length === 0) return cine.length ? cine : undefined;
  const byKey = new Map<string, EnrichedEpisode>();
  for (const ep of tmdb) {
    byKey.set(`${ep.season}:${ep.episode}`, ep);
  }
  const out: EnrichedEpisode[] = [];
  const keys = new Set<string>();
  for (const ep of cine) {
    const key = `${ep.season}:${ep.episode}`;
    keys.add(key);
    const rich = byKey.get(key);
    out.push(
      rich
        ? {
            ...ep,
            title: rich.title || ep.title,
            released: rich.released || ep.released,
            thumbnail: rich.thumbnail || ep.thumbnail,
            overview: rich.overview || ep.overview,
            runtimeMinutes: rich.runtimeMinutes ?? ep.runtimeMinutes,
          }
        : ep
    );
  }
  for (const ep of tmdb) {
    const key = `${ep.season}:${ep.episode}`;
    if (!keys.has(key)) out.push(ep);
  }
  return out.length ? out : undefined;
}

/** TMDB art and copy win; Cinemeta fills ids and episode lists when TMDB is thin. */
export function mergeMetadataTmdbPrimary(
  tmdb: VodCatalogMetadata,
  cinemeta: VodCatalogMetadata | null
): VodCatalogMetadata {
  if (!cinemeta?.matched) return tmdb;
  return {
    ...cinemeta,
    ...tmdb,
    matched: true,
    imdbId: tmdb.imdbId || cinemeta.imdbId,
    tmdbId: tmdb.tmdbId || cinemeta.tmdbId,
    name: tmdb.name || cinemeta.name,
    year: tmdb.year || cinemeta.year,
    poster: tmdb.poster || cinemeta.poster,
    background: tmdb.background || cinemeta.background,
    synopsis: tmdb.synopsis || cinemeta.synopsis,
    rating: tmdb.rating || cinemeta.rating,
    genres: tmdb.genres.length ? tmdb.genres : cinemeta.genres,
    runtime: tmdb.runtime || cinemeta.runtime,
    episodes:
      mergeEpisodesTmdbRich(cinemeta.episodes, tmdb.episodes) ?? tmdb.episodes,
    nextEpisode: cinemeta.nextEpisode ?? tmdb.nextEpisode,
    logo: tmdb.logo || cinemeta.logo,
    director: tmdb.director || cinemeta.director,
    creators: tmdb.creators?.length ? tmdb.creators : cinemeta.creators,
    trailerYoutubeKey:
      tmdb.trailerYoutubeKey || cinemeta.trailerYoutubeKey,
    similar: tmdb.similar?.length ? tmdb.similar : cinemeta.similar,
    source: tmdb.source,
  };
}