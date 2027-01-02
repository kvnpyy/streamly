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
import {
  m3uPrefixLooksValid,
  M3U_VERIFY_PREFIX_BYTES,
  readM3uPlaylistBytesWithLimit,
} from "@/lib/m3u-playlist-verify";
import { fetchXtreamPanelWithRetry } from "@/lib/xtream-upstream-fetch";

const M3U_UA =
  "Mozilla/5.0 (compatible; Streamly/1.0; +https://streamly.app)";

export type M3uNodePlaylistStream = {
  stream: Readable;
  contentLength: number | null;
  destroy: () => void;
};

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

function parseContentLength(
  raw: string | string[] | undefined
): number | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  if (!v) return null;
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.floor(n) : null;
}

function openM3uPlaylistNodeStream(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<M3uNodePlaylistStream> {
  return new Promise((resolve, reject) => {
    const start = (url: string, redirectsLeft: number) => {
      let req: http.ClientRequest | null = null;
      let res: import("node:http").IncomingMessage | null = null;
      const destroy = () => {
        res?.destroy();
        req?.destroy();
      };
      const u = new URL(url);
      const lib = u.protocol === "https:" ? https : http;
      req = lib.request(
        u,
        {
          method: "GET",
          headers: {
            "User-Agent": M3U_UA,
            Accept: "application/vnd.apple.mpegurl, audio/mpegurl, */*",
          },
        },
        (incoming) => {
          res = incoming;
          res.socket?.setNoDelay(true);
          if (
            res.statusCode &&
            res.statusCode >= 300 &&
            res.statusCode < 400 &&
            res.headers.location &&
            redirectsLeft > 0
          ) {
            res.resume();
            destroy();
            start(new URL(res.headers.location, url).href, redirectsLeft - 1);
            return;
          }
          if (!res.statusCode || res.statusCode < 200 || res.statusCode >= 300) {
            res.resume();
            reject(new Error(`M3U playlist HTTP ${res.statusCode ?? "error"}`));
            return;
          }
          const contentLength = parseContentLength(res.headers["content-length"]);
          signal?.addEventListener("abort", destroy, { once: true });
          resolve({
            stream: res,
            contentLength,
            destroy,
          });
        }
      );
      req.on("error", reject);
      signal?.addEventListener("abort", () => req?.destroy(), { once: true });
      req.end();
    };
    start(playlistUrl, 4);
  });
}

function expectedLiveEntriesFromContentLength(
  contentLength: number | null
): number | undefined {
  if (contentLength == null || contentLength < 256) return undefined;
  return Math.min(500_000, Math.ceil(contentLength / 200));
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
  const opened = await openM3uPlaylistNodeStream(playlistUrl, signal);
  try {
    const built = await buildLiveCatalogFromM3uBodyStream(opened.stream, {
      signal,
      expectedLiveEntries: expectedLiveEntriesFromContentLength(
        opened.contentLength
      ),
    });
    if (built.stats.liveCount < 1) {
      throw new Error("No live channels found in the M3U playlist.");
    }
    return bundleFromColumns(built.columns);
  } finally {
    opened.destroy();
  }
}

export async function verifyPlainM3uPlaylistUrl(
  playlistUrl: string,
  signal?: AbortSignal
): Promise<{ ok: true } | { ok: false; error: string }> {
  let prefix: Buffer;
  try {
    prefix = await readM3uPlaylistBytesWithLimit(
      playlistUrl,
      M3U_VERIFY_PREFIX_BYTES,
      signal,
      { range: true }
    );
    if (!m3uPrefixLooksValid(prefix)) {
      prefix = await readM3uPlaylistBytesWithLimit(
        playlistUrl,
        M3U_VERIFY_PREFIX_BYTES,
        signal,
        { range: false }
      );
    }
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") throw e;
    return { ok: false, error: "Could not download the M3U playlist." };
  }
  if (!m3uPrefixLooksValid(prefix)) {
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