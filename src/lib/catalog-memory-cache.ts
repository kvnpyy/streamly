import {
  LIVE_CATALOG_MAX_CACHE_BYTES,
  LIVE_CATALOG_MAX_CACHE_ENTRIES,
  liveCatalogCacheEntryBytes,
} from "@/lib/live-catalog-memory-cache";
import type { LiveCatalogCacheEntry } from "@/lib/live-catalog-server-cache";
import { processSingleton } from "@/lib/process-singleton";
import type { SeriesCacheEntry, VodCacheEntry } from "@/lib/vod-catalog-server-cache-types";
import { vodSeriesCatalogCacheEntryBytes } from "@/lib/xtream-compact-catalog";

export { LIVE_CATALOG_MAX_CACHE_BYTES, LIVE_CATALOG_MAX_CACHE_ENTRIES };

export type CatalogMemoryCacheEntry =
  | {
      kind: "live";
      at: number;
      live: LiveCatalogCacheEntry;
    }
  | { kind: "vod"; at: number; vod: VodCacheEntry }
  | { kind: "series"; at: number; series: SeriesCacheEntry };

function entryBytes(entry: CatalogMemoryCacheEntry): number {
  if (entry.kind === "live") {
    return liveCatalogCacheEntryBytes(entry.live);
  }
  if (entry.kind === "vod") {
    return vodSeriesCatalogCacheEntryBytes(entry.vod);
  }
  return vodSeriesCatalogCacheEntryBytes(entry.series);
}

export function getCatalogMemoryCache(): Map<string, CatalogMemoryCacheEntry> {
  return processSingleton("catalog:memory", () => new Map());
}

export function trimCatalogMemoryCache(
  cache: Map<string, CatalogMemoryCacheEntry>,
  protectedKey?: string
): void {
  const totalBytes = (): number => {
    let sum = 0;
    for (const e of cache.values()) sum += entryBytes(e);
    return sum;
  };

  const evictOldest = (): boolean => {
    let victim: [string, CatalogMemoryCacheEntry] | undefined;
    for (const row of cache.entries()) {
      if (row[0] === protectedKey) continue;
      if (!victim || row[1].at < victim[1].at) victim = row;
    }
    if (!victim) return false;
    cache.delete(victim[0]);
    return true;
  };

  while (cache.size > LIVE_CATALOG_MAX_CACHE_ENTRIES) {
    if (!evictOldest()) break;
  }
  while (totalBytes() > LIVE_CATALOG_MAX_CACHE_BYTES && cache.size > 1) {
    if (!evictOldest()) break;
  }
}

export function setCatalogMemoryCacheEntry(
  cache: Map<string, CatalogMemoryCacheEntry>,
  key: string,
  entry: CatalogMemoryCacheEntry
): void {
  entry.at = Date.now();
  cache.set(key, entry);
  trimCatalogMemoryCache(cache, key);
}