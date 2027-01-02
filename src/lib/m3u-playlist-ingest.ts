import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import {
  estimateM3uColumnsBytesPerStream,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import { m3uColumnStoreByteLength } from "@/lib/m3u-column-binary";
import type { LiveCatalogBundle } from "@/lib/xtream";
import http from "node:http";
import https from "node:https";
import { Readable } from "node:stream";
import { fetchXtreamPanelWithRetry } from "@/lib/xtream-upstream-fetch";

const M3U_UA =
  "Mozilla/5.0 (compatible; Streamly/1.0; +https://streamly.app)";

const VERIFY_RANGE_BYTES = 65_536;

export async function fetchM3uPlaylistResponse(
  playlistUrl: string,
  signal?: AbortSignal,
  opts?: { range?: string }
): Promise<Response> {
  const headers: Record<string, string> = {
    "User-Agent": M3U_UA,
    Accept: "application/vnd.apple.mpegurl, audio/mpegurl, */*",
  };
  if (opts?.range) headers.Range = opts.range;
  const res = await fetchXtreamPanelWithRetry(
    playlistUrl,
    {
      method: "GET",
      headers,
      cache: "no-store",
      signal,
    },
    { attempts: 2 }
  );
  return res;
}

const STREAM_HIGH_WATER_MARK = 64 * 1024;

function bodyToNodeStream(body: ReadableStream<Uint8Array>): Readable {
  return Readable.fromWeb(body as import("stream/web").ReadableStream, {
    highWaterMark: STREAM_HIGH_WATER_MARK,
  });
}

function fetchM3uPlaylistNodeStream(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<Readable> {
  return new Promise((resolve, reject) => {
    const u = new URL(playlistUrl);
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(
      u,
      {
        method: "GET",
        headers: {
          "User-Agent": M3U_UA,
          Accept: "application/vnd.apple.mpegurl, audio/mpegurl, */*",
        },
      },
      (res) => {
        res.socket?.setNoDelay(true);
        if (
          res.statusCode &&
          res.statusCode >= 300 &&
          res.statusCode < 400 &&
          res.headers.location
        ) {
          res.resume();
          void fetchM3uPlaylistNodeStream(
            new URL(res.headers.location, playlistUrl).href,
            signal
          )
            .then(resolve)
            .catch(reject);
          return;
        }
        if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
          res.resume();
          reject(new Error(`M3U playlist HTTP ${res.statusCode ?? "error"}`));
          return;
        }
        resolve(res);
      }
    );
    req.on("error", reject);
    signal?.addEventListener("abort", () => req.destroy(), { once: true });
    req.end();
  });
}

function bundleFromColumns(columns: M3uCatalogColumnsV1): LiveCatalogBundle {
  return {
    categories: columns.categories,
    streams: [],
    countByCategoryId: columns.countByCategoryId,
    m3uStreamUrlPrefix: columns.m3uStreamUrlPrefix,
    m3uColumns: columns,
  };
}

export async function buildLiveCatalogFromM3uBodyStream(
  nodeStream: Readable,
  opts?: {
    signal?: AbortSignal;
    maxLiveEntries?: number;
    expectedLiveEntries?: number;
    memoryPeak?: import("@/lib/m3u-playlist-parse").M3uParseMemoryPeak;
  }
) {
  const built = await buildM3uLiveCatalogFromStream(nodeStream, opts);
  const { columns, stats } = built;
  return {
    columns,
    stats,
    bytesPerStream: estimateM3uColumnsBytesPerStream(columns),
  };
}

/** One HTTP GET + one stream parse → catalog bundle (also satisfies verify). */
export async function fetchLiveCatalogFromM3uPlaylist(
  playlistUrl: string,
  opts?: { signal?: AbortSignal }
): Promise<LiveCatalogBundle> {
  const signal = opts?.signal;
  const nodeStream = await fetchM3uPlaylistNodeStream(playlistUrl, signal);
  const built = await buildLiveCatalogFromM3uBodyStream(nodeStream, { signal });
  if (built.stats.liveCount < 1) {
    throw new Error("No live channels found in the M3U playlist.");
  }
  return bundleFromColumns(built.columns);
}

export async function verifyPlainM3uPlaylistUrl(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  let res: Response;
  try {
    res = await fetchM3uPlaylistResponse(playlistUrl, signal, {
      range: `bytes=0-${VERIFY_RANGE_BYTES - 1}`,
    });
    if (res.status === 416 || res.status === 404 || !res.ok) {
      res = await fetchM3uPlaylistResponse(playlistUrl, signal);
    }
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

/** Serialize catalog for size accounting without duplicating column JSON twice. */
export function estimateLiveCatalogBundleJsonBytes(
  bundle: LiveCatalogBundle
): number {
  const cols = bundle.m3uColumns;
  if (cols && bundle.streams.length === 0) {
    const meta = JSON.stringify({
      categories: bundle.categories,
      countByCategoryId: bundle.countByCategoryId ?? {},
      streams: [],
      m3uStreamUrlPrefix: bundle.m3uStreamUrlPrefix ?? cols.m3uStreamUrlPrefix,
    });
    return meta.length - 1 + m3uColumnStoreByteLength(cols) + 32;
  }
  return Buffer.byteLength(JSON.stringify(bundle), "utf8");
}