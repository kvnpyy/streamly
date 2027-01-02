import {
  getCatalogMemoryCache,
  setCatalogMemoryCacheEntry,
} from "@/lib/catalog-memory-cache";
import {
  buildXtreamSeriesColumns,
  buildXtreamVodColumns,
  seriesItemLookup,
  vodStreamLookup,
} from "@/lib/xtream-compact-catalog";
import {
  seriesItemByIdMap,
  vodStreamByIdMap,
} from "@/lib/vod-catalog-stream-map";
import type { SeriesCacheEntry, VodCacheEntry } from "@/lib/vod-catalog-server-cache-types";
import {
  catalogDiskKey,
  readCatalogDisk,
  writeCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";
import { fetchSeriesCatalogOnServer } from "@/lib/xtream-server-series-catalog";
import { fetchVodCatalogOnServer } from "@/lib/xtream-server-vod-catalog";
import type { SeriesCatalogBundle, VodCatalogBundle } from "@/lib/vod-catalog-bundle";
import { buildIdsByCategory } from "@/lib/vod-catalog-index";
import { parsePositiveRouteId } from "@/lib/utils";

export type { SeriesCacheEntry, VodCacheEntry } from "@/lib/vod-catalog-server-cache-types";
export {
  seriesCatalogBundleFull,
  vodCatalogBundleFull,
} from "@/lib/xtream-compact-catalog";

const TTL_MS = 180_000;
const refreshingVodKeys = new Set<string>();
const refreshingSeriesKeys = new Set<string>();

function setVodMemoryCache(key: string, entry: VodCacheEntry): void {
  setCatalogMemoryCacheEntry(getCatalogMemoryCache(), key, {
    kind: "vod",
    at: entry.at,
    vod: entry,
  });
}

function setSeriesMemoryCache(key: string, entry: SeriesCacheEntry): void {
  setCatalogMemoryCacheEntry(getCatalogMemoryCache(), key, {
    kind: "series",
    at: entry.at,
    series: entry,
  });
}

function normalizeVodBundle(bundle: VodCatalogBundle): VodCacheEntry {
  const index =
    bundle.idsByCategory && Object.keys(bundle.idsByCategory).length > 0
      ? bundle.idsByCategory
      : buildIdsByCategory(
          bundle.streams ?? [],
          (s) => String(s.category_id),
          (s) => s.stream_id
        );
  const normalized: VodCatalogBundle = { ...bundle, idsByCategory: index };
  const streams = bundle.streams ?? [];
  const vodColumns =
    streams.length > 0 ? buildXtreamVodColumns(normalized) : null;
  return {
    bundle: vodColumns
      ? {
          categories: normalized.categories,
          countByCategoryId: normalized.countByCategoryId,
          idsByCategory: index,
          streams: [],
        }
      : normalized,
    index,
    streamById: vodColumns ? vodStreamLookup(vodColumns) : vodStreamByIdMap(streams),
    vodColumns,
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
  const normalized: SeriesCatalogBundle = { ...bundle, idsByCategory: index };
  const streams = bundle.streams ?? [];
  const seriesColumns =
    streams.length > 0 ? buildXtreamSeriesColumns(normalized) : null;
  return {
    bundle: seriesColumns
      ? {
          categories: normalized.categories,
          countByCategoryId: normalized.countByCategoryId,
          idsByCategory: index,
          streams: [],
        }
      : normalized,
    index,
    seriesById: seriesColumns
      ? seriesItemLookup(seriesColumns)
      : seriesItemByIdMap(streams),
    seriesColumns,
    at: Date.now(),
  };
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
      setVodMemoryCache(key, normalizeVodBundle(bundle));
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
      setSeriesMemoryCache(key, normalizeSeriesBundle(bundle));
    })
    .catch(() => {})
    .finally(() => {
      refreshingSeriesKeys.delete(key);
    });
}

function vodMemoryHit(key: string, now: number): VodCacheEntry | null {
  const row = getCatalogMemoryCache().get(key);
  if (!row || row.kind !== "vod") return null;
  if (now - row.vod.at >= TTL_MS) return null;
  return row.vod;
}

function seriesMemoryHit(key: string, now: number): SeriesCacheEntry | null {
  const row = getCatalogMemoryCache().get(key);
  if (!row || row.kind !== "series") return null;
  if (now - row.series.at >= TTL_MS) return null;
  return row.series;
}

export async function getCachedVodCatalogEntry(creds: {
  server: string;
  username: string;
  password: string;
}): Promise<VodCacheEntry> {
  const key = catalogDiskKey("vod", creds);
  const now = Date.now();
  const hit = vodMemoryHit(key, now);
  if (hit) return hit;

  const diskHit = await readCatalogDisk<VodCatalogBundle>(key);
  if (diskHit) {
    const entry = normalizeVodBundle(diskHit);
    setVodMemoryCache(key, entry);
    return entry;
  }

  const staleDisk = await readCatalogDisk<VodCatalogBundle>(key, now, {
    allowStale: true,
  });
  if (staleDisk) {
    const entry = normalizeVodBundle(staleDisk);
    setVodMemoryCache(key, entry);
    refreshVodCatalogInBackground(creds, key);
    return entry;
  }

  try {
    const bundle = await fetchVodCatalogOnServer(creds);
    void writeCatalogDisk(key, bundle).catch(() => {});
    const entry = normalizeVodBundle(bundle);
    setVodMemoryCache(key, entry);
    return entry;
  } catch {
    throw new Error("Could not load movie catalog.");
  }
}

export async function getCachedSeriesCatalogEntry(creds: {
  server: string;
  username: string;
  password: string;
}): Promise<SeriesCacheEntry> {
  const key = catalogDiskKey("series", creds);
  const now = Date.now();
  const hit = seriesMemoryHit(key, now);
  if (hit) return hit;

  const diskHit = await readCatalogDisk<SeriesCatalogBundle>(key);
  if (diskHit) {
    const entry = normalizeSeriesBundle(diskHit);
    setSeriesMemoryCache(key, entry);
    return entry;
  }

  const staleDisk = await readCatalogDisk<SeriesCatalogBundle>(key, now, {
    allowStale: true,
  });
  if (staleDisk) {
    const entry = normalizeSeriesBundle(staleDisk);
    setSeriesMemoryCache(key, entry);
    refreshSeriesCatalogInBackground(creds, key);
    return entry;
  }

  try {
    const bundle = await fetchSeriesCatalogOnServer(creds);
    void writeCatalogDisk(key, bundle).catch(() => {});
    const entry = normalizeSeriesBundle(bundle);
    setSeriesMemoryCache(key, entry);
    return entry;
  } catch {
    throw new Error("Could not load series catalog.");
  }
}

export function evictVodCatalogMemoryCache(creds: {
  server: string;
  username: string;
  password: string;
}): void {
  getCatalogMemoryCache().delete(catalogDiskKey("vod", creds));
}

export function evictSeriesCatalogMemoryCache(creds: {
  server: string;
  username: string;
  password: string;
}): void {
  getCatalogMemoryCache().delete(catalogDiskKey("series", creds));
}