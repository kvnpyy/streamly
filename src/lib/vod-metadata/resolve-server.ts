import "server-only";

import {
  fetchCinemetaMeta,
  cinemetaMetaToCatalog,
  findNextEpisode,
  resolveCinemetaByTitle,
} from "@/lib/vod-metadata/cinemeta";
import {
  metadataCacheKey,
  metadataEpisodesMissingTmdbFields,
  readMetadataCache,
  writeMetadataCache,
} from "@/lib/vod-metadata/cache";
import { normalizeImdbId, normalizeTmdbId } from "@/lib/vod-metadata/match-id";
import { enrichTmdbCatalogMetadata } from "@/lib/vod-metadata/tmdb-catalog-extras";
import {
  mergeMetadataTmdbPrimary,
  resolveTmdbMetadata,
} from "@/lib/vod-metadata/tmdb-enrich";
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

async function resolveCinemetaLayer(
  kind: VodCatalogKind,
  lookup: { title: string; year: string | null; imdbId: string | null },
  signal?: AbortSignal
): Promise<VodCatalogMetadata | null> {
  let meta: VodCatalogMetadata | null = null;
  if (lookup.imdbId) {
    const raw = await fetchCinemetaMeta(kind, lookup.imdbId, signal);
    meta = cinemetaMetaToCatalog(kind, raw);
  }
  if (!meta?.matched && lookup.title) {
    meta = await resolveCinemetaByTitle(
      kind,
      lookup.title,
      lookup.year,
      signal
    );
  }
  return meta?.matched ? meta : null;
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
  if (cached && !metadataEpisodesMissingTmdbFields(cached)) {
    return applyNextEpisode(cached, lookup);
  }

  const token = process.env.TMDB_API_TOKEN?.trim();
  let meta: VodCatalogMetadata | null = null;

  if (token) {
    const [tmdbMeta, cinemetaMeta] = await Promise.all([
      resolveTmdbMetadata(
        kind,
        { title, year, imdbId, tmdbId },
        token,
        signal
      ),
      resolveCinemetaLayer(kind, { title, year, imdbId }, signal),
    ]);
    if (tmdbMeta?.matched && cinemetaMeta) {
      meta = mergeMetadataTmdbPrimary(tmdbMeta, cinemetaMeta);
    } else if (tmdbMeta?.matched) {
      meta = tmdbMeta;
    } else if (cinemetaMeta) {
      meta = cinemetaMeta;
    }
    if (meta?.matched && meta.tmdbId) {
      meta = await enrichTmdbCatalogMetadata(meta, token, signal);
    }
  } else {
    meta = await resolveCinemetaLayer(
      kind,
      { title, year, imdbId },
      signal
    );
    if (meta && tmdbId && !meta.tmdbId) {
      meta = { ...meta, tmdbId };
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