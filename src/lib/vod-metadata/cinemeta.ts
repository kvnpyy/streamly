import { extractYear } from "@/lib/discovery/normalize-title";
import {
  pickCinemetaSearchHit,
  type CinemetaSearchHit,
  normalizeImdbId,
} from "@/lib/vod-metadata/match-id";
import type {
  EnrichedEpisode,
  VodCatalogKind,
  VodCatalogMetadata,
} from "@/lib/vod-metadata/types";

const CINEMETA = "https://v3-cinemeta.strem.io";

type CinemetaVideo = {
  id?: string;
  season?: number;
  episode?: number;
  title?: string;
  name?: string;
  released?: string;
  thumbnail?: string;
};

type CinemetaMeta = {
  id?: string;
  moviedb_id?: number | string;
  type?: string;
  name?: string;
  year?: string;
  releaseInfo?: string;
  poster?: string;
  background?: string;
  description?: string;
  imdbRating?: string;
  genre?: string[] | string;
  runtime?: string;
  videos?: CinemetaVideo[];
};

function parseGenres(raw: CinemetaMeta["genre"]): string[] {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map((g) => String(g).trim()).filter(Boolean);
  return String(raw)
    .split(/[,/|]/)
    .map((g) => g.trim())
    .filter(Boolean);
}

function mapEpisodes(videos: CinemetaVideo[] | undefined): EnrichedEpisode[] {
  if (!videos?.length) return [];
  const out: EnrichedEpisode[] = [];
  for (const v of videos) {
    const season = v.season;
    const episode = v.episode;
    const title = v.title?.trim() || v.name?.trim();
    if (season == null || episode == null || !title) continue;
    if (!Number.isFinite(season) || !Number.isFinite(episode)) continue;
    out.push({
      season: Math.floor(season),
      episode: Math.floor(episode),
      title: title.slice(0, 200),
      released: v.released?.trim() || undefined,
      thumbnail: v.thumbnail?.trim() || undefined,
    });
  }
  out.sort(
    (a, b) =>
      a.season - b.season || a.episode - b.episode
  );
  return out;
}

export function cinemetaMetaToCatalog(
  kind: VodCatalogKind,
  meta: CinemetaMeta | null | undefined
): VodCatalogMetadata | null {
  if (!meta?.id || !meta.name) return null;
  const imdbId = normalizeImdbId(meta.id);
  const year =
    extractYear(meta.year) ??
    extractYear(meta.releaseInfo) ??
    extractYear(meta.name) ??
    null;
  const episodes =
    kind === "series" ? mapEpisodes(meta.videos) : undefined;
  return {
    kind,
    matched: true,
    imdbId,
    tmdbId:
      meta.moviedb_id != null && /^\d+$/.test(String(meta.moviedb_id).trim())
        ? String(meta.moviedb_id).trim()
        : null,
    name: meta.name.trim(),
    year,
    poster: meta.poster?.trim() || null,
    background: meta.background?.trim() || null,
    synopsis: meta.description?.trim() || null,
    rating: meta.imdbRating?.trim() || null,
    genres: parseGenres(meta.genre),
    runtime: meta.runtime?.trim() || null,
    episodes,
    nextEpisode: null,
    source: "cinemeta",
  };
}

export async function fetchCinemetaMeta(
  kind: VodCatalogKind,
  imdbId: string,
  signal?: AbortSignal
): Promise<CinemetaMeta | null> {
  const id = normalizeImdbId(imdbId);
  if (!id) return null;
  const res = await fetch(`${CINEMETA}/meta/${kind}/${encodeURIComponent(id)}.json`, {
    signal,
    next: { revalidate: 86400 },
  });
  if (!res.ok) return null;
  const body = (await res.json()) as { meta?: CinemetaMeta };
  return body.meta ?? null;
}

type CinemetaCatalogMeta = {
  id?: string;
  name?: string;
  year?: string;
  releaseInfo?: string;
  poster?: string;
  imdbRating?: string;
};

export async function fetchCinemetaCatalog(
  kind: VodCatalogKind,
  catalogId: string,
  signal?: AbortSignal
): Promise<CinemetaCatalogMeta[]> {
  const slug = catalogId.trim();
  if (!slug) return [];
  const res = await fetch(
    `${CINEMETA}/catalog/${kind}/${slug}.json`,
    { signal, next: { revalidate: 3600 } }
  );
  if (!res.ok) return [];
  const body = (await res.json()) as { metas?: CinemetaCatalogMeta[] };
  return body.metas ?? [];
}

export async function searchCinemeta(
  kind: VodCatalogKind,
  title: string,
  signal?: AbortSignal
): Promise<CinemetaSearchHit[]> {
  const q = title.trim().slice(0, 120);
  if (!q) return [];
  const res = await fetch(
    `${CINEMETA}/catalog/${kind}/search/search=${encodeURIComponent(q)}.json`,
    { signal, next: { revalidate: 3600 } }
  );
  if (!res.ok) return [];
  const body = (await res.json()) as { metas?: CinemetaSearchHit[] };
  return body.metas ?? [];
}

export async function resolveCinemetaByTitle(
  kind: VodCatalogKind,
  title: string,
  year: string | null | undefined,
  signal?: AbortSignal
): Promise<VodCatalogMetadata | null> {
  const hits = await searchCinemeta(kind, title, signal);
  const pick = pickCinemetaSearchHit(title, year, hits);
  if (!pick?.id) return null;
  const meta = await fetchCinemetaMeta(kind, pick.id, signal);
  return cinemetaMetaToCatalog(kind, meta);
}

export function findNextEpisode(
  episodes: EnrichedEpisode[] | undefined,
  resumeSeason: number | null | undefined,
  resumeEpisode: number | null | undefined
): EnrichedEpisode | null {
  if (!episodes?.length) return null;
  if (resumeSeason == null || resumeEpisode == null) {
    return episodes[0] ?? null;
  }
  const idx = episodes.findIndex(
    (e) => e.season === resumeSeason && e.episode === resumeEpisode
  );
  if (idx < 0) return episodes[0] ?? null;
  return episodes[idx + 1] ?? null;
}