import "server-only";

import {
  fetchCinemetaMeta,
  cinemetaMetaToCatalog,
  findNextEpisode,
  resolveCinemetaByTitle,
} from "@/lib/vod-metadata/cinemeta";
import {
  metadataCacheKey,
  readMetadataCache,
  writeMetadataCache,
} from "@/lib/vod-metadata/cache";
import { normalizeImdbId, normalizeTmdbId } from "@/lib/vod-metadata/match-id";
import { mergeMetadata, resolveTmdbMetadata } from "@/lib/vod-metadata/tmdb-enrich";
import type {
  VodCatalogKind,
  VodCatalogMetadata,
  VodMetadataLookup,
} from "@/lib/vod-metadata/types";

function emptyMetadata(kind: VodCatalogKind): VodCatalogMetadata {
  return {
    kind,
    matched: false,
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
  };
}

export async function resolveVodCatalogMetadata(
  lookup: VodMetadataLookup,
  signal?: AbortSignal
): Promise<VodCatalogMetadata> {
  const kind = lookup.kind;
  const title = lookup.title.trim();
  const year = lookup.year?.trim() || null;
  const imdbId = normalizeImdbId(lookup.imdbId);
  const tmdbId = normalizeTmdbId(lookup.tmdbId);

  const cacheKey = metadataCacheKey({ kind, imdbId, tmdbId, title, year });
  const cached = await readMetadataCache(cacheKey);
  if (cached) {
    return applyNextEpisode(cached, lookup);
  }

  let meta: VodCatalogMetadata | null = null;

  if (imdbId) {
    const raw = await fetchCinemetaMeta(kind, imdbId, signal);
    meta = cinemetaMetaToCatalog(kind, raw);
  }

  if (!meta?.matched && title) {
    meta = await resolveCinemetaByTitle(kind, title, year, signal);
  }

  const token = process.env.TMDB_API_TOKEN?.trim();
  if (token) {
    const shouldTmdb =
      !meta?.matched ||
      !meta.poster ||
      !meta.synopsis ||
      (kind === "series" && !(meta.episodes?.length ?? 0));
    if (shouldTmdb) {
      const tmdbMeta = await resolveTmdbMetadata(
        kind,
        { title, year, imdbId, tmdbId },
        token,
        signal
      );
      if (meta?.matched) meta = mergeMetadata(meta, tmdbMeta);
      else if (tmdbMeta?.matched) meta = tmdbMeta;
    } else if (meta?.matched && tmdbId && !meta.tmdbId) {
      const tmdbMeta = await resolveTmdbMetadata(
        kind,
        { title, year, imdbId, tmdbId },
        token,
        signal
      );
      meta = mergeMetadata(meta, tmdbMeta);
    }
  }

  const out = meta?.matched ? meta : emptyMetadata(kind);
  out.name = out.name || title || null;
  out.year = out.year || year;
  if (imdbId) out.imdbId = out.imdbId || imdbId;
  if (tmdbId) out.tmdbId = out.tmdbId || tmdbId;

  const withNext = applyNextEpisode(out, lookup);
  await writeMetadataCache(cacheKey, withNext);
  return withNext;
}

function applyNextEpisode(
  meta: VodCatalogMetadata,
  lookup: VodMetadataLookup
): VodCatalogMetadata {
  if (meta.kind !== "series") return meta;
  const next = findNextEpisode(
    meta.episodes,
    lookup.resumeSeason,
    lookup.resumeEpisode
  );
  return { ...meta, nextEpisode: next };
}