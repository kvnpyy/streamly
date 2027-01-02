import {
  lookupM3uStreamIdsForCategory,
  materializeM3uLiveStream,
  m3uCatalogStreamCount,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import {
  cancelLiveCatalogInflightBuild,
  fetchLiveCatalogForPlaylistDeduped,
} from "@/lib/live-catalog-fetch-inflight";
import {
  getCatalogMemoryCache,
  setCatalogMemoryCacheEntry,
} from "@/lib/catalog-memory-cache";
import {
  buildXtreamLiveColumns,
  materializeXtreamLiveStream,
  type XtreamLiveColumnsV1,
} from "@/lib/xtream-compact-catalog";
import { lookupStreamIdsForCategory } from "@/lib/live-stream-index";
import {
  liveCatalogTotalStreams,
  materializeLiveCatalogStreams,
  streamByIdMapForCatalog,
} from "@/lib/live-catalog-stream-map";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
import type { LiveCatalogBundle } from "@/lib/xtream";
import {
  deleteLiveCatalogDiskFiles,
  liveCatalogDiskKey,
  readLiveCatalogDisk,
  writeLiveCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import type { LiveStream } from "@/lib/xtream-types";

export type LiveCatalogCacheEntry = {
  bundle: LiveCatalogBundle;
  index: Record<string, number[]>;
  streamById: Map<number, LiveStream> | null;
  m3uColumns: M3uCatalogColumnsV1 | null;
  xtreamLiveColumns?: XtreamLiveColumnsV1 | null;
  at: number;
};

type CacheEntry = LiveCatalogCacheEntry;

const TTL_MS = 180_000;
const refreshingKeys = new Set<string>();
const inflightEntry = new Map<string, Promise<LiveCatalogCacheEntry>>();

function setMemoryCacheEntry(key: string, entry: LiveCatalogCacheEntry): void {
  setCatalogMemoryCacheEntry(getCatalogMemoryCache(), key, {
    kind: "live",
    at: entry.at,
    live: entry,
  });
}

function liveMemoryHit(key: string, now: number): LiveCatalogCacheEntry | null {
  const row = getCatalogMemoryCache().get(key);
  if (!row || row.kind !== "live") return null;
  if (now - row.live.at >= TTL_MS) return null;
  return row.live;
}

function bundleFromDisk(
  disk: Awaited<ReturnType<typeof readLiveCatalogDisk>>
): LiveCatalogBundle | null {
  if (!disk) return null;
  return {
    categories: disk.categories,
    streams: disk.streams,
    countByCategoryId: disk.countByCategoryId,
    streamIdsByCategory: disk.m3uColumns
      ? undefined
      : (disk.streamIdsByCategory ??
        (disk.streams.length
          ? buildStreamIdsByCategory(disk.streams)
          : undefined)),
    m3uStreamUrlPrefix:
      disk.m3uStreamUrlPrefix ?? disk.m3uColumns?.m3uStreamUrlPrefix,
    m3uColumns: disk.m3uColumns,
  };
}

function normalizeBundle(bundle: LiveCatalogBundle): CacheEntry {
  const index =
    bundle.streamIdsByCategory &&
    Object.keys(bundle.streamIdsByCategory).length > 0
      ? bundle.streamIdsByCategory
      : bundle.m3uColumns
        ? {}
        : bundle.streams.length
          ? buildStreamIdsByCategory(bundle.streams)
          : {};

  if (bundle.m3uColumns) {
    const cols = bundle.m3uColumns;
    return {
      bundle: {
        categories: bundle.categories,
        countByCategoryId: bundle.countByCategoryId,
        streams: [],
        m3uStreamUrlPrefix: cols.m3uStreamUrlPrefix,
      },
      index,
      streamById: null,
      m3uColumns: cols,
      xtreamLiveColumns: null,
      at: Date.now(),
    };
  }

  const streams = bundle.streams ?? [];
  if (streams.length > 0) {
    const counts =
      bundle.countByCategoryId ??
      Object.fromEntries(
        Object.entries(index).map(([k, v]) => [k, v.length])
      );
    const cols = buildXtreamLiveColumns(
      bundle.categories,
      streams,
      counts,
      index
    );
    return {
      bundle: {
        categories: bundle.categories,
        countByCategoryId: counts,
        streams: [],
        streamIdsByCategory: index,
      },
      index,
      streamById: {
        get(streamId: number) {
          return materializeXtreamLiveStream(cols, streamId) ?? undefined;
        },
      } as unknown as Map<number, LiveStream>,
      m3uColumns: null,
      xtreamLiveColumns: cols,
      at: Date.now(),
    };
  }

  return {
    bundle,
    index,
    streamById: streamByIdMapForCatalog(streams),
    m3uColumns: null,
    xtreamLiveColumns: null,
    at: Date.now(),
  };
}

function refreshLiveCatalogInBackground(
  creds: IptvPlaylistCredentials,
  key: string
) {
  if (refreshingKeys.has(key)) return;
  refreshingKeys.add(key);
  void fetchLiveCatalogForPlaylistDeduped(creds, key)
    .then((bundle) => {
      void writeLiveCatalogDisk(key, bundle).catch(() => {});
      setMemoryCacheEntry(key, normalizeBundle(bundle));
    })
    .catch(() => {})
    .finally(() => {
      refreshingKeys.delete(key);
    });
}

export function materializeCachedStreams(
  entry: LiveCatalogCacheEntry,
  ids: number[],
  limit: number
): LiveStream[] {
  return materializeLiveCatalogStreams(entry, ids, limit);
}

/** Lazy `Map` for code paths that still call `.get(stream_id)` on plain M3U catalogs. */
/** Bundle view for API responses (reattaches compact M3U columns once). */
export function liveCatalogBundleView(
  entry: LiveCatalogCacheEntry
): LiveCatalogBundle {
  if (entry.m3uColumns) {
    return {
      ...entry.bundle,
      m3uColumns: entry.m3uColumns,
      streamIdsByCategory: entry.index,
    };
  }
  return {
    ...entry.bundle,
    streamIdsByCategory: entry.index,
  };
}

export function catalogStreamLookup(
  entry: LiveCatalogCacheEntry
): Map<number, LiveStream> {
  if (entry.streamById) return entry.streamById;
  const cols = entry.m3uColumns;
  if (cols) {
    return {
      get(streamId: number) {
        return materializeM3uLiveStream(cols, streamId) ?? undefined;
      },
    } as unknown as Map<number, LiveStream>;
  }
  const liveCols = entry.xtreamLiveColumns;
  if (!liveCols) return new Map();
  return {
    get(streamId: number) {
      return materializeXtreamLiveStream(liveCols, streamId) ?? undefined;
    },
  } as unknown as Map<number, LiveStream>;
}

export { liveCatalogTotalStreams };

export function streamIdsForCatalogCategory(
  entry: LiveCatalogCacheEntry,
  categoryId: string
): number[] {
  if (entry.m3uColumns) {
    return lookupM3uStreamIdsForCategory(entry.m3uColumns, categoryId);
  }
  return lookupStreamIdsForCategory(entry.index, categoryId) ?? [];
}

export function streamIdsForCatalogAll(
  entry: LiveCatalogCacheEntry,
  limit: number,
  allowedCategoryIds?: ReadonlySet<string>
): number[] {
  if (entry.m3uColumns) {
    return m3uStreamIdsAll(entry.m3uColumns, limit, allowedCategoryIds);
  }
  const { index } = entry;
  const out: number[] = [];
  for (const [catId, ids] of Object.entries(index)) {
    if (!ids?.length) continue;
    if (allowedCategoryIds && !allowedCategoryIds.has(String(catId))) continue;
    for (let i = 0; i < ids.length && out.length < limit; i++) {
      out.push(ids[i]!);
    }
    if (out.length >= limit) break;
  }
  return out;
}

function m3uStreamIdsAll(
  columns: M3uCatalogColumnsV1,
  limit: number,
  allowedCategoryIds?: ReadonlySet<string>
): number[] {
  const out: number[] = [];
  const n = m3uCatalogStreamCount(columns);
  for (let i = 0; i < n && out.length < limit; i++) {
    if (allowedCategoryIds) {
      const catIdx = columns.cat[i]!;
      const catId = String(columns.categories[catIdx]!.category_id);
      if (!allowedCategoryIds.has(catId)) continue;
    }
    out.push(i + 1);
  }
  return out;
}

export function evictLiveCatalogMemoryCache(
  creds: IptvPlaylistCredentials
): void {
  const key = liveCatalogDiskKey(creds);
  getCatalogMemoryCache().delete(key);
  inflightEntry.delete(key);
  cancelLiveCatalogInflightBuild(key);
}

/** Drop in-memory and on-disk cached catalog for this playlist (delete / URL change). */
export async function purgeLiveCatalogCacheForPlaylist(
  creds: IptvPlaylistCredentials
): Promise<void> {
  const key = liveCatalogDiskKey(creds);
  evictLiveCatalogMemoryCache(creds);
  await deleteLiveCatalogDiskFiles(key);
}

async function loadLiveCatalogCacheEntry(
  creds: IptvPlaylistCredentials,
  key: string
): Promise<LiveCatalogCacheEntry> {
  const now = Date.now();
  const diskHit = await readLiveCatalogDisk(key);
  const freshBundle = bundleFromDisk(diskHit);
  if (freshBundle) {
    const entry = normalizeBundle(freshBundle);
    setMemoryCacheEntry(key, entry);
    return entry;
  }

  const staleDisk = await readLiveCatalogDisk(key, now, { allowStale: true });
  const staleBundle = bundleFromDisk(staleDisk);
  if (staleBundle) {
    const entry = normalizeBundle(staleBundle);
    setMemoryCacheEntry(key, entry);
    refreshLiveCatalogInBackground(creds, key);
    return entry;
  }

  const bundle = await fetchLiveCatalogForPlaylistDeduped(creds, key);
  void writeLiveCatalogDisk(key, bundle).catch(() => {});
  const entry = normalizeBundle(bundle);
  setMemoryCacheEntry(key, entry);
  return entry;
}

/**
 * In-memory live catalog for API routes — avoids re-reading and re-parsing the
 * full on-disk JSON on every shelf / channel request.
 */
export async function getCachedLiveCatalogEntry(
  creds: IptvPlaylistCredentials
): Promise<LiveCatalogCacheEntry> {
  const key = liveCatalogDiskKey(creds);
  const now = Date.now();
  const hit = liveMemoryHit(key, now);
  if (hit) return hit;

  const pending = inflightEntry.get(key);
  if (pending) return pending;

  const load = loadLiveCatalogCacheEntry(creds, key)
    .catch(() => {
      throw new Error("Could not load live catalog.");
    })
    .finally(() => {
      if (inflightEntry.get(key) === load) inflightEntry.delete(key);
    });
  inflightEntry.set(key, load);
  return load;
}