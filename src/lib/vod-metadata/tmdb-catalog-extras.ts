import { extractYear } from "@/lib/discovery/normalize-title";
import { normalizeImdbId } from "@/lib/vod-metadata/match-id";
import type {
  CatalogSimilarItem,
  VodCatalogKind,
  VodCatalogMetadata,
} from "@/lib/vod-metadata/types";

const TMDB_BASE = "https://api.themoviedb.org/3";
const TMDB_IMG = "https://image.tmdb.org/t/p";

async function tmdbFetch(path: string, token: string, signal?: AbortSignal) {
  return fetch(`${TMDB_BASE}${path}`, {
    headers: { Authorization: `Bearer ${token}` },
    signal,
    next: { revalidate: 86_400 },
  });
}

function posterUrl(path: string | null | undefined, size: "w342" | "w780"): string | null {
  if (!path?.trim()) return null;
  return `${TMDB_IMG}/${size}${path}`;
}

function pickYoutubeTrailer(
  videos?: Array<{ site?: string; type?: string; key?: string; official?: boolean }>
): string | null {
  const list = videos ?? [];
  const yt = list.filter((v) => v.site === "YouTube" && v.key?.trim());
  const trailer =
    yt.find((v) => v.type === "Trailer" && v.official) ??
    yt.find((v) => v.type === "Trailer") ??
    yt.find((v) => v.type === "Teaser") ??
    yt[0];
  return trailer?.key?.trim() ?? null;
}

function pickLogo(
  logos?: Array<{ file_path?: string; iso_639_1?: string | null }>
): string | null {
  const list = logos ?? [];
  const en =
    list.find((l) => l.iso_639_1 === "en" && l.file_path) ??
    list.find((l) => !l.iso_639_1 && l.file_path) ??
    list.find((l) => l.file_path);
  return posterUrl(en?.file_path ?? null, "w780");
}

type SimilarRow = {
  id?: number;
  title?: string;
  name?: string;
  poster_path?: string | null;
  vote_average?: number;
  release_date?: string;
  first_air_date?: string;
};

async function imdbForTmdbId(
  kind: VodCatalogKind,
  tmdbId: number,
  token: string,
  signal?: AbortSignal
): Promise<string | null> {
  const res = await tmdbFetch(
    `/${kind === "movie" ? "movie" : "tv"}/${tmdbId}/external_ids`,
    token,
    signal
  );
  if (!res.ok) return null;
  const body = (await res.json()) as { imdb_id?: string };
  return normalizeImdbId(body.imdb_id);
}

async function mapSimilarRows(
  kind: VodCatalogKind,
  rows: SimilarRow[],
  token: string,
  signal: AbortSignal | undefined,
  limit: number
): Promise<CatalogSimilarItem[]> {
  const seen = new Set<number>();
  const out: CatalogSimilarItem[] = [];
  for (const row of rows) {
    const id = row.id;
    if (id == null || seen.has(id)) continue;
    seen.add(id);
    const title = (row.title || row.name || "").trim();
    if (!title) continue;
    const imdbId = await imdbForTmdbId(kind, id, token, signal);
    if (!imdbId) continue;
    const year =
      extractYear(row.release_date) ?? extractYear(row.first_air_date) ?? null;
    out.push({
      imdbId,
      title,
      year,
      poster: posterUrl(row.poster_path, "w342"),
      rating:
        row.vote_average != null && row.vote_average > 0
          ? row.vote_average.toFixed(1)
          : null,
    });
    if (out.length >= limit) break;
  }
  return out;
}

export async function enrichTmdbCatalogMetadata(
  base: VodCatalogMetadata,
  token: string,
  signal?: AbortSignal
): Promise<VodCatalogMetadata> {
  const tmdbParam = base.tmdbId?.trim();
  if (!tmdbParam || !/^\d+$/.test(tmdbParam) || !base.matched) return base;
  const mediaPath = base.kind === "movie" ? "movie" : "tv";
  const id = Number(tmdbParam);

  const append =
    "credits,videos,images,external_ids" +
    (base.kind === "movie" ? "" : "");
  const detailRes = await tmdbFetch(
    `/${mediaPath}/${id}?append_to_response=${append}`,
    token,
    signal
  );
  if (!detailRes.ok) return base;

  const detail = (await detailRes.json()) as {
    credits?: {
      cast?: Array<{ name?: string }>;
      crew?: Array<{ name?: string; job?: string }>;
    };
    videos?: { results?: Array<{ site?: string; type?: string; key?: string; official?: boolean }> };
    images?: {
      logos?: Array<{ file_path?: string; iso_639_1?: string | null }>;
    };
    created_by?: Array<{ name?: string }>;
  };

  const director =
    detail.credits?.crew
      ?.find((c) => c.job === "Director" && c.name?.trim())
      ?.name?.trim() ?? null;

  const creators =
    base.kind === "series"
      ? (detail.created_by ?? [])
          .map((c) => c.name?.trim() || "")
          .filter(Boolean)
          .slice(0, 4)
      : [];

  const trailerYoutubeKey = pickYoutubeTrailer(detail.videos?.results);
  const logo = pickLogo(detail.images?.logos);

  const similarPath = base.kind === "movie" ? "movie" : "tv";
  const [similarRes, recRes] = await Promise.all([
    tmdbFetch(`/${similarPath}/${id}/similar?page=1`, token, signal),
    tmdbFetch(`/${similarPath}/${id}/recommendations?page=1`, token, signal),
  ]);

  const similarRows: SimilarRow[] = [];
  if (similarRes.ok) {
    const body = (await similarRes.json()) as { results?: SimilarRow[] };
    similarRows.push(...(body.results ?? []));
  }
  if (recRes.ok) {
    const body = (await recRes.json()) as { results?: SimilarRow[] };
    similarRows.push(...(body.results ?? []));
  }

  const similar = await mapSimilarRows(
    base.kind,
    similarRows,
    token,
    signal,
    12
  );

  return {
    ...base,
    logo: logo || base.logo,
    director: director || base.director,
    creators: creators.length ? creators : base.creators,
    trailerYoutubeKey: trailerYoutubeKey || base.trailerYoutubeKey,
    similar: similar.length ? similar : base.similar,
  };
}