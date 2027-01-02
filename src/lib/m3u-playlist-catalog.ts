import "server-only";

import {
  buildM3uLiveCatalogFromStream,
  estimateM3uCatalogBytesPerStream,
} from "@/lib/m3u-playlist-parse";
import { Readable } from "node:stream";
import { fetchXtreamPanelWithRetry } from "@/lib/xtream-upstream-fetch";

const M3U_UA =
  "Mozilla/5.0 (compatible; Streamly/1.0; +https://streamly.app)";

export async function fetchM3uPlaylistResponse(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<Response> {
  const res = await fetchXtreamPanelWithRetry(
    playlistUrl,
    {
      method: "GET",
      headers: {
        "User-Agent": M3U_UA,
        Accept: "application/vnd.apple.mpegurl, audio/mpegurl, */*",
      },
      cache: "no-store",
      signal,
    },
    { attempts: 2 }
  );
  return res;
}

function bodyToNodeStream(body: ReadableStream<Uint8Array>): Readable {
  return Readable.fromWeb(body as import("stream/web").ReadableStream);
}

export async function buildLiveCatalogFromM3uBodyStream(
  nodeStream: Readable,
  opts?: {
    signal?: AbortSignal;
    maxLiveEntries?: number;
    expectedLiveEntries?: number;
  }
) {
  const built = await buildM3uLiveCatalogFromStream(nodeStream, opts);
  return {
    categories: built.categories,
    streams: built.streams,
    countByCategoryId: built.countByCategoryId,
    streamIdsByCategory: built.streamIdsByCategory,
    stats: built.stats,
    m3uStreamUrlPrefix: built.m3uStreamUrlPrefix,
    bytesPerStream: estimateM3uCatalogBytesPerStream(built.streams),
  };
}

export async function verifyPlainM3uPlaylistUrl(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  let res: Response;
  try {
    res = await fetchM3uPlaylistResponse(playlistUrl, signal);
  } catch {
    return { ok: false, error: "Could not download the M3U playlist." };
  }
  if (!res.ok) {
    return {
      ok: false,
      error: `Playlist server returned HTTP ${res.status}.`,
    };
  }
  if (!res.body) {
    return { ok: false, error: "Playlist response had no body." };
  }
  const nodeStream = bodyToNodeStream(res.body);
  const built = await buildLiveCatalogFromM3uBodyStream(nodeStream, {
    signal,
    maxLiveEntries: 1,
  });
  if (built.stats.liveCount < 1) {
    return {
      ok: false,
      error: "No live channels found in the M3U playlist.",
    };
  }
  return { ok: true };
}

export async function fetchLiveCatalogFromM3uPlaylist(
  playlistUrl: string,
  opts?: { signal?: AbortSignal }
): Promise<{
  categories: import("@/lib/xtream-types").Category[];
  streams: import("@/lib/xtream-types").LiveStream[];
  countByCategoryId: Record<string, number>;
  streamIdsByCategory: Record<string, number[]>;
  m3uStreamUrlPrefix?: string;
}> {
  const signal = opts?.signal;
  const res = await fetchM3uPlaylistResponse(playlistUrl, signal);
  if (!res.ok) {
    throw new Error(`M3U playlist HTTP ${res.status}`);
  }
  if (!res.body) {
    throw new Error("M3U playlist response had no body.");
  }
  const nodeStream = bodyToNodeStream(res.body);
  const built = await buildLiveCatalogFromM3uBodyStream(nodeStream, { signal });
  return {
    categories: built.categories,
    streams: built.streams,
    countByCategoryId: built.countByCategoryId,
    streamIdsByCategory: built.streamIdsByCategory,
    m3uStreamUrlPrefix: built.m3uStreamUrlPrefix,
  };
}