import type { SeriesItem, VodStream } from "@/lib/xtream-types";
import type { SeriesCatalogBundle, VodCatalogBundle } from "@/lib/vod-catalog-bundle";

export const VOD_CATALOG_MAX_CACHE_ENTRIES = 4;
export const VOD_CATALOG_MAX_CACHE_BYTES = 128 * 1024 * 1024;

export function estimateVodCatalogCacheBytes(bundle: VodCatalogBundle): number {
  const streams = bundle.streams ?? [];
  let n = 4096 + (bundle.categories?.length ?? 0) * 160;
  const index = bundle.idsByCategory;
  if (index) n += Object.keys(index).length * 32;
  for (const s of streams) {
    n +=
      128 +
      String(s.name ?? "").length * 2 +
      String(s.stream_icon ?? "").length * 2 +
      String(s.direct_source ?? "").length * 2 +
      String(s.container_extension ?? "").length * 2;
  }
  if (index) {
    for (const ids of Object.values(index)) {
      if (ids?.length) n += ids.length * 4;
    }
  }
  return n;
}

export function estimateSeriesCatalogCacheBytes(
  bundle: SeriesCatalogBundle
): number {
  const streams = bundle.streams ?? [];
  let n = 4096 + (bundle.categories?.length ?? 0) * 160;
  const index = bundle.idsByCategory;
  if (index) n += Object.keys(index).length * 32;
  for (const s of streams) {
    n +=
      160 +
      String(s.name ?? "").length * 2 +
      String(s.cover ?? "").length * 2 +
      String(s.plot ?? "").length * 2;
  }
  if (index) {
    for (const ids of Object.values(index)) {
      if (ids?.length) n += ids.length * 4;
    }
  }
  return n;
}

type TimedEntry = { at: number };

export function trimTimedCatalogMemoryCache<T extends TimedEntry>(
  cache: Map<string, T>,
  bytesOf: (entry: T) => number,
  protectedKey?: string
): void {
  const totalBytes = (): number => {
    let sum = 0;
    for (const e of cache.values()) sum += bytesOf(e);
    return sum;
  };

  const evictOldest = (): boolean => {
    let victim: [string, T] | undefined;
    for (const row of cache.entries()) {
      if (row[0] === protectedKey) continue;
      if (!victim || row[1].at < victim[1].at) victim = row;
    }
    if (!victim) return false;
    cache.delete(victim[0]);
    return true;
  };

  while (cache.size > VOD_CATALOG_MAX_CACHE_ENTRIES) {
    if (!evictOldest()) break;
  }
  while (totalBytes() > VOD_CATALOG_MAX_CACHE_BYTES && cache.size > 1) {
    if (!evictOldest()) break;
  }
}

export function vodCatalogEntryBytes(entry: {
  bundle: VodCatalogBundle;
  streamById: Map<number, VodStream>;
}): number {
  return estimateVodCatalogCacheBytes(entry.bundle);
}

export function seriesCatalogEntryBytes(entry: {
  bundle: SeriesCatalogBundle;
  seriesById: Map<number, SeriesItem>;
}): number {
  return estimateSeriesCatalogCacheBytes(entry.bundle);
}