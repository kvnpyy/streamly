import {
  seriesItemByIdMap,
  vodStreamByIdMap,
} from "@/lib/vod-catalog-stream-map";
import {
  catalogDiskKey,
  readCatalogDisk,
  writeCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";
import { fetchSeriesCatalogOnServer } from "@/lib/xtream-server-series-catalog";
import { fetchVodCatalogOnServer } from "@/lib/xtream-server-vod-catalog";
import type { SeriesItem, VodStream } from "@/lib/xtream-types";
import type { SeriesCatalogBundle, VodCatalogBundle } from "@/lib/vod-catalog-bundle";
import { buildIdsByCategory } from "@/lib/vod-catalog-index";
import {
  seriesCatalogEntryBytes,
  trimTimedCatalogMemoryCache,
  vodCatalogEntryBytes,
} from "@/lib/vod-catalog-memory-cache";
import { parsePositiveRouteId } from "@/lib/utils";

type VodCacheEntry = {
  bundle: VodCatalogBundle;
  index: Record<string, number[]>;
  streamById: Map<number, VodStream>;
  at: number;
};

type SeriesCacheEntry = {
  bundle: SeriesCatalogBundle;
  index: Record<string, number[]>;
  seriesById: Map<number, SeriesItem>;
  at: number;
};

const TTL_MS = 180_000;
const vodCache = new Map<string, VodCacheEntry>();
const seriesCache = new Map<string, SeriesCacheEntry>();
const refreshingVodKeys = new Set<string>();
const refreshingSeriesKeys = new Set<string>();

function normalizeVodBundle(bundle: VodCatalogBundle): VodCacheEntry {
  const index =
    bundle.idsByCategory && Object.keys(bundle.idsByCategory).length > 0
      ? bundle.idsByCategory
      : buildIdsByCategory(
          bundle.streams ?? [],
          (s) => String(s.category_id),
          (s) => s.stream_id
        );
  return {
    bundle: { ...bundle, idsByCategory: index },
    index,
    streamById: vodStreamByIdMap(bundle.streams ?? []),
    at: Date.now(),
  };
}

function normalizeSeriesBundle(bundle: SeriesCatalogBundle): SeriesCacheEntry {
  const index =
    bundle.idsByCategory && Object.keys(bundle.idsByCategory).length > 0
      ? bundle.idsByCategory
      : buildIdsByCategory(
          bundle.streams ?? [],
          (s) => String(s.category_id),
          (s) => parsePositiveRouteId(s.series_id)!
        );
  return {
    bundle: { ...bundle, idsByCategory: index },
    index,
    seriesById: seriesItemByIdMap(bundle.streams ?? []),
    at: Date.now(),
  };
}

function setVodCacheEntry(key: string, entry: VodCacheEntry): void {
  entry.at = Date.now();
  vodCache.set(key, entry);
  trimTimedCatalogMemoryCache(vodCache, vodCatalogEntryBytes, key);
}

function setSeriesCacheEntry(key: string, entry: SeriesCacheEntry): void {
  entry.at = Date.now();
  seriesCache.set(key, entry);
  trimTimedCatalogMemoryCache(seriesCache, seriesCatalogEntryBytes, key);
}

function refreshVodCatalogInBackground(
  creds: { server: string; username: string; password: string },
  key: string
) {
  if (refreshingVodKeys.has(key)) return;
  refreshingVodKeys.add(key);
  void fetchVodCatalogOnServer(creds)
    .then((bundle) => {
      void writeCatalogDisk(key, bundle).catch(() => {});
      setVodCacheEntry(key, normalizeVodBundle(bundle));
    })
    .catch(() => {})
    .finally(() => {
      refreshingVodKeys.delete(key);
    });
}

function refreshSeriesCatalogInBackground(
  creds: { server: string; username: string; password: string },
  key: string
) {
  if (refreshingSeriesKeys.has(key)) return;
  refreshingSeriesKeys.add(key);
  void fetchSeriesCatalogOnServer(creds)
    .then((bundle) => {
      void writeCatalogDisk(key, bundle).catch(() => {});
      setSeriesCacheEntry(key, normalizeSeriesBundle(bundle));
    })
    .catch(() => {})
    .finally(() => {
      refreshingSeriesKeys.delete(key);
    });
}

export async function getCachedVodCatalogEntry(creds: {
  server: string;
  username: string;
  password: string;
}): Promise<VodCacheEntry> {
  const key = catalogDiskKey("vod", creds);
  const now = Date.now();
  const hit = vodCache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit;

  const diskHit = await readCatalogDisk<VodCatalogBundle>(key);
  if (diskHit) {
    const entry = normalizeVodBundle(diskHit);
    setVodCacheEntry(key, entry);
    return entry;
  }

  const staleDisk = await readCatalogDisk<VodCatalogBundle>(key, now, {
    allowStale: true,
  });
  if (staleDisk) {
    const entry = normalizeVodBundle(staleDisk);
    setVodCacheEntry(key, entry);
    refreshVodCatalogInBackground(creds, key);
    return entry;
  }

  try {
    const bundle = await fetchVodCatalogOnServer(creds);
    void writeCatalogDisk(key, bundle).catch(() => {});
    const entry = normalizeVodBundle(bundle);
    setVodCacheEntry(key, entry);
    return entry;
  } catch {
    throw new Error("Could not load movie catalog.");
  }
}

export function __vodCatalogCacheSizeForTests(): number {
  return vodCache.size;
}

export function __clearVodCatalogMemoryForTests(): void {
  vodCache.clear();
  seriesCache.clear();
}

export function __vodCatalogMemoryBytesForTests(): number {
  let sum = 0;
  for (const e of vodCache.values()) sum += vodCatalogEntryBytes(e);
  return sum;
}

export function __seriesCatalogCacheSizeForTests(): number {
  return seriesCache.size;
}

/** Force TTL misses on next lookup (production soak / tests). */
export function __expireVodAndSeriesCatalogMemoryForTests(): void {
  const stale = 0;
  for (const e of vodCache.values()) e.at = stale;
  for (const e of seriesCache.values()) e.at = stale;
}

export async function getCachedSeriesCatalogEntry(creds: {
  server: string;
  username: string;
  password: string;
}): Promise<SeriesCacheEntry> {
  const key = catalogDiskKey("series", creds);
  const now = Date.now();
  const hit = seriesCache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit;

  const diskHit = await readCatalogDisk<SeriesCatalogBundle>(key);
  if (diskHit) {
    const entry = normalizeSeriesBundle(diskHit);
    setSeriesCacheEntry(key, entry);
    return entry;
  }

  const staleDisk = await readCatalogDisk<SeriesCatalogBundle>(key, now, {
    allowStale: true,
  });
  if (staleDisk) {
    const entry = normalizeSeriesBundle(staleDisk);
    setSeriesCacheEntry(key, entry);
    refreshSeriesCatalogInBackground(creds, key);
    return entry;
  }

  try {
    const bundle = await fetchSeriesCatalogOnServer(creds);
    void writeCatalogDisk(key, bundle).catch(() => {});
    const entry = normalizeSeriesBundle(bundle);
    setSeriesCacheEntry(key, entry);
    return entry;
  } catch {
    throw new Error("Could not load series catalog.");
  }
}
