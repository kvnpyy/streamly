import {
  expandLiveStreamsForPlayback,
  resolveM3uDirectSource,
} from "@/lib/m3u-playlist-parse";
import type { LiveCatalogBundle } from "@/lib/xtream";
import type { LiveStream } from "@/lib/xtream-types";

export function expandLiveStreamDirectSource(
  stream: LiveStream,
  m3uStreamUrlPrefix?: string
): LiveStream {
  if (!m3uStreamUrlPrefix?.trim()) return stream;
  const full = resolveM3uDirectSource(stream.direct_source, m3uStreamUrlPrefix);
  if (full === stream.direct_source) return stream;
  return { ...stream, direct_source: full };
}

export function expandLiveCatalogBundleForClient(
  bundle: LiveCatalogBundle
): LiveCatalogBundle {
  if (!bundle.m3uStreamUrlPrefix?.trim()) return bundle;
  return {
    ...bundle,
    streams: expandLiveStreamsForPlayback(
      bundle.streams,
      bundle.m3uStreamUrlPrefix
    ),
    m3uStreamUrlPrefix: undefined,
  };
}