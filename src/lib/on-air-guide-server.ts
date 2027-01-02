import "server-only";

import { serverEpgAccountKey } from "@/lib/epg-server-title-cache";
import {
  createXmltvWindowParser,
  linkGuideChannels,
  type OnAirGuideIndex,
} from "@/lib/on-air-guide";
import { tryParseHttpUrl } from "@/lib/utils";
import { fetchXtreamPanelWithRetry } from "@/lib/xtream-upstream-fetch";
import type { LiveStream, XtreamCredentials } from "@/lib/xtream-types";

const READY_TTL_MS = 20 * 60 * 1000;
const EMPTY_TTL_MS = 10 * 60 * 1000;
const FETCH_TIMEOUT_MS = 25_000;
const MAX_BYTES = 96 * 1024 * 1024;
export const ON_AIR_GUIDE_MAX_CACHE_BYTES = 32 * 1024 * 1024;
const ON_AIR_GUIDE_MAX_ENTRIES = 24;

type CacheRow = OnAirGuideIndex & { expiresAt: number; cacheBytes: number };

const cache = new Map<string, CacheRow>();
let cacheTotalBytes = 0;
const inflight = new Map<string, Promise<OnAirGuideIndex>>();

function emptyIndex(): OnAirGuideIndex {
  return {
    builtAt: Date.now(),
    programmes: [],
    streamIdsByChannelId: new Map(),
    source: "none",
  };
}

export function onAirGuideIndexBytes(index: OnAirGuideIndex): number {
  let n = 256;
  for (const p of index.programmes) {
    n += 48 + (p.channelId.length + p.title.length) * 2;
  }
  for (const ids of index.streamIdsByChannelId.values()) {
    n += 32 + ids.length * 8;
  }
  return n;
}

function expiresAtFor(index: OnAirGuideIndex): number {
  const ttl = index.source === "xmltv" ? READY_TTL_MS : EMPTY_TTL_MS;
  return index.builtAt + ttl;
}

function fresh(row: CacheRow, nowMs: number): boolean {
  return nowMs < row.expiresAt;
}

function purgeExpired(nowMs: number): void {
  for (const [k, row] of cache) {
    if (nowMs < row.expiresAt) continue;
    cacheTotalBytes -= row.cacheBytes;
    cache.delete(k);
  }
}

function evictOldest(): void {
  let victim: [string, CacheRow] | undefined;
  for (const row of cache) {
    if (!victim || row[1].builtAt < victim[1].builtAt) victim = row;
  }
  if (!victim) return;
  cacheTotalBytes -= victim[1].cacheBytes;
  cache.delete(victim[0]);
}

function trimCache(): void {
  while (cache.size > ON_AIR_GUIDE_MAX_ENTRIES && cache.size > 0) {
    evictOldest();
  }
  while (cacheTotalBytes > ON_AIR_GUIDE_MAX_CACHE_BYTES && cache.size > 0) {
    evictOldest();
  }
}

function rememberGuide(key: string, index: OnAirGuideIndex): OnAirGuideIndex {
  const prev = cache.get(key);
  if (prev) {
    cacheTotalBytes -= prev.cacheBytes;
    cache.delete(key);
  }
  const cacheBytes = onAirGuideIndexBytes(index);
  const row: CacheRow = {
    ...index,
    expiresAt: expiresAtFor(index),
    cacheBytes,
  };
  cache.set(key, row);
  cacheTotalBytes += cacheBytes;
  trimCache();
  return index;
}

async function downloadGuide(
  creds: XtreamCredentials,
  streams: LiveStream[]
): Promise<OnAirGuideIndex> {
  const serverUrl = tryParseHttpUrl(creds.server);
  if (!serverUrl) return emptyIndex();

  const upstream = new URL("xmltv.php", serverUrl);
  upstream.searchParams.set("username", creds.username);
  upstream.searchParams.set("password", creds.password);

  let res: Response;
  try {
    res = await fetchXtreamPanelWithRetry(
      upstream.toString(),
      {
        method: "GET",
        headers: {
          Accept: "application/xml,text/xml,*/*",
          "User-Agent":
            "Mozilla/5.0 (Linux; Android 9; SM-G960F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 IPTVSmartersPlayer/3.1.5",
        },
        cache: "no-store",
        signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),
      },
      { attempts: 1 }
    );
  } catch {
    return emptyIndex();
  }

  if (!res.ok || !res.body) return emptyIndex();

  const nowSec = Math.floor(Date.now() / 1000);
  const parser = createXmltvWindowParser(nowSec);
  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let bytes = 0;
  let sawXml = false;

  try {
    while (bytes < MAX_BYTES) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      const text = decoder.decode(value, { stream: true });
      if (!sawXml) {
        const head = text.slice(0, 800).trimStart();
        if (head.startsWith("{") || head.startsWith("<!DOCTYPE html")) {
          await reader.cancel().catch(() => {});
          return emptyIndex();
        }
        if (
          head.includes("<tv") ||
          head.includes("<channel") ||
          head.includes("<programme") ||
          head.includes("<?xml")
        ) {
          sawXml = true;
        }
      }
      parser.push(text);
    }
    parser.push(decoder.decode());
    parser.finish();
  } catch {
    return emptyIndex();
  } finally {
    reader.releaseLock?.();
  }

  if (!sawXml || parser.programmes.length === 0) return emptyIndex();

  return {
    builtAt: Date.now(),
    programmes: parser.programmes,
    streamIdsByChannelId: linkGuideChannels(parser.channels, streams),
    source: "xmltv",
  };
}

function indexFromRow(row: CacheRow): OnAirGuideIndex {
  return {
    builtAt: row.builtAt,
    programmes: row.programmes,
    streamIdsByChannelId: row.streamIdsByChannelId,
    source: row.source,
  };
}

/** Cached provider guide for what’s on now and in the next few hours. */
export async function getOnAirGuide(
  creds: XtreamCredentials,
  streams: LiveStream[]
): Promise<OnAirGuideIndex> {
  const key = serverEpgAccountKey(creds);
  const now = Date.now();
  purgeExpired(now);
  const hit = cache.get(key);
  if (hit && fresh(hit, now)) return indexFromRow(hit);

  const pending = inflight.get(key);
  if (pending) return hit ? indexFromRow(hit) : pending;

  const job = downloadGuide(creds, streams)
    .then((index) => rememberGuide(key, index))
    .finally(() => {
      inflight.delete(key);
    });
  inflight.set(key, job);

  if (hit) {
    void job.catch(() => {});
    return indexFromRow(hit);
  }
  return job;
}

export function clearOnAirGuideCacheForTests(): void {
  cache.clear();
  cacheTotalBytes = 0;
  inflight.clear();
}

export function onAirGuideCacheBytesForTests(): number {
  return cacheTotalBytes;
}

export function onAirGuideCacheEntryCountForTests(): number {
  return cache.size;
}