import type { M3uCatalogColumnsV1 } from "@/lib/m3u-compact-catalog";
import { m3uColumnStoreByteLength } from "@/lib/m3u-column-binary";
import type { LiveCatalogBundle } from "@/lib/xtream";
import {
  xtreamLiveColumnsByteLength,
  type XtreamLiveColumnsV1,
} from "@/lib/xtream-compact-catalog";
import type { LiveStream } from "@/lib/xtream-types";

export type LiveCatalogMemoryCacheEntry = {
  bundle: LiveCatalogBundle;
  m3uColumns: M3uCatalogColumnsV1 | null;
  xtreamLiveColumns?: XtreamLiveColumnsV1 | null;
  streamById: Map<number, LiveStream> | null;
  index: Record<string, number[]>;
  at: number;
};

/**
 * Shared across live + VOD + series. Main kept up to 4 per map (12 total).
 * Sized so 4 concurrent playlists × 3 catalog kinds stay hot without disk re-reads.
 */
export const LIVE_CATALOG_MAX_CACHE_ENTRIES = 12;
/** Retained catalog RAM budget — fits 12 measured compact Xtream catalogs (see catalog-memory-cache.measure.test.ts). */
export const LIVE_CATALOG_MAX_CACHE_BYTES = 128 * 1024 * 1024;

export function estimateXtreamCatalogCacheBytes(
  bundle: LiveCatalogBundle
): number {
  const streams = bundle.streams;
  let n = 4096 + (bundle.categories?.length ?? 0) * 160;
  const counts = bundle.countByCategoryId;
  if (counts) n += Object.keys(counts).length * 32;
  for (const s of streams) {
    n +=
      112 +
      String(s.name ?? "").length * 2 +
      String(s.stream_icon ?? "").length * 2 +
      String(s.direct_source ?? "").length * 2;
  }
  const index = bundle.streamIdsByCategory;
  if (index) {
    for (const ids of Object.values(index)) {
      if (ids?.length) n += ids.length * 4;
    }
  }
  return n;
}

export function liveCatalogCacheEntryBytes(
  entry: Pick<
    LiveCatalogMemoryCacheEntry,
    "bundle" | "m3uColumns" | "xtreamLiveColumns" | "streamById"
  >
): number {
  if (entry.m3uColumns) {
    return m3uColumnStoreByteLength(entry.m3uColumns);
  }
  if (entry.xtreamLiveColumns) {
    return xtreamLiveColumnsByteLength(entry.xtreamLiveColumns);
  }
  return estimateXtreamCatalogCacheBytes(entry.bundle);
}

export function trimLiveCatalogMemoryCache(
  cache: Map<string, LiveCatalogMemoryCacheEntry>,
  protectedKey?: string
): void {
  const totalBytes = (): number => {
    let sum = 0;
    for (const e of cache.values()) sum += liveCatalogCacheEntryBytes(e);
    return sum;
  };

  const evictOldest = (): boolean => {
    let victim: [string, LiveCatalogMemoryCacheEntry] | undefined;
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
  // Never evict `protectedKey` — a single catalog may exceed the byte budget alone.
  while (totalBytes() > LIVE_CATALOG_MAX_CACHE_BYTES && cache.size > 1) {
    if (!evictOldest()) break;
  }
}

export function setLiveCatalogMemoryCacheEntry(
  cache: Map<string, LiveCatalogMemoryCacheEntry>,
  key: string,
  entry: LiveCatalogMemoryCacheEntry
): void {
  entry.at = Date.now();
  cache.set(key, entry);
  trimLiveCatalogMemoryCache(cache, key);
}

/** True when loading `key` would evict every other resident entry (449062d regression). */
export function singleEntryEvictionPolicyWouldDropOthers(
  cache: Map<string, LiveCatalogMemoryCacheEntry>,
  key: string
): boolean {
  if (cache.size <= 1) return false;
  for (const k of cache.keys()) {
    if (k !== key) return true;
  }
  return false;
}