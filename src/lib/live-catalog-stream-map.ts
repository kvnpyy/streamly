import {
  materializeM3uLiveStreams,
  m3uCatalogStreamCount,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import type { LiveCatalogBundle } from "@/lib/xtream";
import { expandLiveStreamDirectSource } from "@/lib/m3u-playlist-client-expand";
import type { LiveStream } from "@/lib/xtream-types";

export function streamByIdMapForCatalog(streams: LiveStream[]): Map<number, LiveStream> {
  const map = new Map<number, LiveStream>();
  for (const s of streams) map.set(s.stream_id, s);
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
  if (!entry.streamById) return [];
  return materializeStreamIds(entry.streamById, ids, limit, prefix);
}

export function liveCatalogTotalStreams(entry: {
  bundle: LiveCatalogBundle;
  m3uColumns: M3uCatalogColumnsV1 | null;
}): number {
  if (entry.m3uColumns) return m3uCatalogStreamCount(entry.m3uColumns);
  return entry.bundle.streams.length;
}