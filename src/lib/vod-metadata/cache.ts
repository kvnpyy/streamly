import "server-only";

import { getDb } from "@/db";
import { vodMetadataCache } from "@/db/schema";
import type { VodCatalogMetadata } from "@/lib/vod-metadata/types";

export function metadataEpisodesMissingTmdbFields(
  meta: VodCatalogMetadata
): boolean {
  if (meta.kind !== "series") return false;
  const episodes = meta.episodes ?? [];
  if (episodes.length === 0) return false;
  return episodes.some(
    (ep) =>
      !(ep.overview?.trim()) ||
      ep.runtimeMinutes == null ||
      ep.runtimeMinutes <= 0
  );
}
import { eq } from "drizzle-orm";

const TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Entries cached before this instant are ignored (episode TMDB merge, runtime/overview). */
export const CINEMETA_MAPPING_FIXED_AT_MS = Date.UTC(2027, 0, 1, 0, 0);

export function metadataCacheKey(parts: {
  kind: string;
  imdbId?: string | null;
  tmdbId?: string | null;
  title?: string;
  year?: string | null;
}): string {
  const imdb = parts.imdbId?.trim().toLowerCase();
  if (imdb) return `${parts.kind}:imdb:${imdb}`;
  const tmdb = parts.tmdbId?.trim();
  if (tmdb) return `${parts.kind}:tmdb:${tmdb}`;
  const title = (parts.title || "").trim().toLowerCase().slice(0, 120);
  const year = (parts.year || "").trim();
  return `${parts.kind}:title:${title}:${year}`;
}

export async function readMetadataCache(
  cacheKey: string
): Promise<VodCatalogMetadata | null> {
  const rows = await getDb()
    .select()
    .from(vodMetadataCache)
    .where(eq(vodMetadataCache.id, cacheKey))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.cachedAt.getTime() < CINEMETA_MAPPING_FIXED_AT_MS) return null;
  const age = Date.now() - row.cachedAt.getTime();
  if (age > TTL_MS) return null;
  try {
    return JSON.parse(row.payloadJson) as VodCatalogMetadata;
  } catch {
    return null;
  }
}

export async function writeMetadataCache(
  cacheKey: string,
  payload: VodCatalogMetadata
): Promise<void> {
  const now = new Date();
  await getDb()
    .insert(vodMetadataCache)
    .values({
      id: cacheKey,
      payloadJson: JSON.stringify(payload),
      cachedAt: now,
    })
    .onConflictDoUpdate({
      target: vodMetadataCache.id,
      set: { payloadJson: JSON.stringify(payload), cachedAt: now },
    });
}