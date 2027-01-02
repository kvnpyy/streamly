import {
  materializeM3uLiveStreams,
  m3uCatalogStreamCount,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import {
  materializeXtreamLiveStream,
  type XtreamLiveColumnsV1,
} from "@/lib/xtream-compact-catalog";
import type { LiveCatalogBundle } from "@/lib/xtream";
import { expandLiveStreamDirectSource } from "@/lib/m3u-playlist-client-expand";
import type { LiveStream } from "@/lib/xtream-types";

type CacheEntry = {
  map: Map<number, LiveStream>;
  at: number;
};

const MAP_TTL_MS = 120_000;
const mapCache = new Map<string, CacheEntry>();

function cacheKey(streams: LiveStream[]): string {
  const n = streams.length;
  if (n === 0) return "0";
  return `${n}:${streams[0]!.stream_id}:${streams[n - 1]!.stream_id}`;
}

/** One pass over the catalog streams array per cache key — reused across shelf/channel API calls. */
export function streamByIdMapForCatalog(streams: LiveStream[]): Map<number, LiveStream> {
  const key = cacheKey(streams);
  const now = Date.now();
  const hit = mapCache.get(key);
  if (hit && now - hit.at < MAP_TTL_MS) return hit.map;

  const map = new Map<number, LiveStream>();
  for (const s of streams) map.set(s.stream_id, s);
  mapCache.set(key, { map, at: now });
  if (mapCache.size > 6) {
    const oldest = [...mapCache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
    if (oldest) mapCache.delete(oldest[0]);
  }
  return map;
}

export function materializeStreamIds(
  byId: Map<number, LiveStream>,
  ids: number[],
  limit: number,
  m3uStreamUrlPrefix?: string
): LiveStream[] {
  if (!ids.length) return [];
  const out: LiveStream[] = [];
  for (let i = 0; i < ids.length && out.length < limit; i++) {
    const s = byId.get(ids[i]!);
    if (s) {
      out.push(expandLiveStreamDirectSource(s, m3uStreamUrlPrefix));
    }
  }
  return out;
}

export function materializeLiveCatalogStreams(
  entry: {
    streamById: Map<number, LiveStream> | null;
    m3uColumns: M3uCatalogColumnsV1 | null;
    xtreamLiveColumns?: XtreamLiveColumnsV1 | null;
    bundle: LiveCatalogBundle;
  },
  ids: number[],
  limit: number
): LiveStream[] {
  const prefix =
    entry.m3uColumns?.m3uStreamUrlPrefix ?? entry.bundle.m3uStreamUrlPrefix;
  if (entry.m3uColumns) {
    const rows = materializeM3uLiveStreams(entry.m3uColumns, ids, limit);
    if (!prefix?.trim()) return rows;
    return rows.map((s) => expandLiveStreamDirectSource(s, prefix));
  }
  if (entry.xtreamLiveColumns) {
    const cols = entry.xtreamLiveColumns;
    const out: LiveStream[] = [];
    for (let i = 0; i < ids.length && out.length < limit; i++) {
      const s = materializeXtreamLiveStream(cols, ids[i]!);
      if (s) out.push(expandLiveStreamDirectSource(s, prefix));
    }
    return out;
  }
  if (!entry.streamById) return [];
  return materializeStreamIds(entry.streamById, ids, limit, prefix);
}

export function liveCatalogTotalStreams(entry: {
  bundle: LiveCatalogBundle;
  m3uColumns: M3uCatalogColumnsV1 | null;
  xtreamLiveColumns?: XtreamLiveColumnsV1 | null;
}): number {
  if (entry.m3uColumns) return m3uCatalogStreamCount(entry.m3uColumns);
  if (entry.xtreamLiveColumns) return entry.xtreamLiveColumns.rows;
  return entry.bundle.streams.length;
}
