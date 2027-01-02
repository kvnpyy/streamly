import {
  buildM3uStreamIndex,
  materializeM3uLiveStream,
} from "@/lib/m3u-compact-catalog";
import {
  liveCatalogTotalStreams,
  materializeLiveCatalogStreams,
  streamByIdMapForCatalog,
} from "@/lib/live-catalog-stream-map";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
import type { M3uCatalogColumnsV1 } from "@/lib/m3u-compact-catalog";
import type { LiveCatalogBundle } from "@/lib/xtream";
import {
  liveCatalogDiskKey,
  readLiveCatalogDisk,
  writeLiveCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";
import { fetchLiveCatalogForPlaylist } from "@/lib/iptv-playlist-server";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import type { LiveStream } from "@/lib/xtream-types";

export type LiveCatalogCacheEntry = {
  bundle: LiveCatalogBundle;
  index: Record<string, number[]>;
  streamById: Map<number, LiveStream> | null;
  m3uColumns: M3uCatalogColumnsV1 | null;
  at: number;
};

type CacheEntry = LiveCatalogCacheEntry;

const TTL_MS = 180_000;
const cache = new Map<string, CacheEntry>();
const refreshingKeys = new Set<string>();

function bundleFromDisk(
  disk: Awaited<ReturnType<typeof readLiveCatalogDisk>>
): LiveCatalogBundle | null {
  if (!disk) return null;
  return {
    categories: disk.categories,
    streams: disk.streams,
    countByCategoryId: disk.countByCategoryId,
    streamIdsByCategory:
      disk.streamIdsByCategory ??
      (disk.m3uColumns
        ? buildM3uStreamIndex(disk.m3uColumns)
        : disk.streams.length
          ? buildStreamIdsByCategory(disk.streams)
          : undefined),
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
        ? buildM3uStreamIndex(bundle.m3uColumns)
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
      at: Date.now(),
    };
  }

  return {
    bundle,
    index,
    streamById: streamByIdMapForCatalog(bundle.streams),
    m3uColumns: null,
    at: Date.now(),
  };
}

function trimCacheIfNeeded() {
  if (cache.size <= 4) return;
  const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
  if (oldest) cache.delete(oldest[0]);
}

function refreshLiveCatalogInBackground(
  creds: IptvPlaylistCredentials,
  key: string
) {
  if (refreshingKeys.has(key)) return;
  refreshingKeys.add(key);
  void fetchLiveCatalogForPlaylist(creds)
    .then((bundle) => {
      void writeLiveCatalogDisk(key, bundle).catch(() => {});
      cache.set(key, normalizeBundle(bundle));
      trimCacheIfNeeded();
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
  if (!cols) return new Map();
  return {
    get(streamId: number) {
      return materializeM3uLiveStream(cols, streamId) ?? undefined;
    },
  } as unknown as Map<number, LiveStream>;
}

export { liveCatalogTotalStreams };

/**
 * In-memory live catalog for API routes — avoids re-reading and re-parsing the
 * full on-disk JSON on every shelf / channel request.
 */
export async function getCachedLiveCatalogEntry(
  creds: IptvPlaylistCredentials
): Promise<LiveCatalogCacheEntry> {
  const key = liveCatalogDiskKey(creds);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL_MS) return hit;

  const diskHit = await readLiveCatalogDisk(key);
  const freshBundle = bundleFromDisk(diskHit);
  if (freshBundle) {
    const entry = normalizeBundle(freshBundle);
    cache.set(key, entry);
    return entry;
  }

  const staleDisk = await readLiveCatalogDisk(key, now, { allowStale: true });
  const staleBundle = bundleFromDisk(staleDisk);
  if (staleBundle) {
    const entry = normalizeBundle(staleBundle);
    cache.set(key, entry);
    refreshLiveCatalogInBackground(creds, key);
    return entry;
  }

  try {
    const bundle = await fetchLiveCatalogForPlaylist(creds);
    void writeLiveCatalogDisk(key, bundle).catch(() => {});
    const entry = normalizeBundle(bundle);
    cache.set(key, entry);
    trimCacheIfNeeded();
    return entry;
  } catch {
    throw new Error("Could not load live catalog.");
  }
}