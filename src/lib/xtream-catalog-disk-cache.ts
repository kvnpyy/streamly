import { createWriteStream } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { finished } from "node:stream/promises";
import path from "node:path";
import type { Category, LiveStream } from "@/lib/xtream-types";
import { XTREAM_CATALOG_CACHE_MAX_AGE_SEC } from "@/lib/xtream-catalog-cache";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { iptvPlaylistCacheKey } from "@/lib/iptv-playlist-cache-key";

export type LiveCatalogBundle = {
  categories: Category[];
  streams: LiveStream[];
  countByCategoryId?: Record<string, number>;
  streamIdsByCategory?: Record<string, number[]>;
  m3uStreamUrlPrefix?: string;
  m3uColumns?: import("@/lib/m3u-compact-catalog").M3uCatalogColumnsV1;
};

/**
 * Catalogues cached before the server cap was raised were cut at exactly this
 * many streams. Treat them as a miss so they are rebuilt in full instead of
 * being served (even as stale) with late categories empty.
 */
const LEGACY_TRUNCATED_LIVE_STREAM_COUNT = 18_000;

type DiskEnvelope = {
  expiresAt: number;
  bundle: LiveCatalogBundle;
};

function cacheRoot(): string {
  const root =
    process.env.XTREAM_CACHE_DIR?.trim() ||
    path.join(process.cwd(), ".cache", "xtream-catalog");
  return root;
}

export function liveCatalogDiskKey(creds: IptvPlaylistCredentials): string {
  return iptvPlaylistCacheKey(creds);
}

function filePath(key: string): string {
  return path.join(cacheRoot(), `${key}.json`);
}

export async function readLiveCatalogDisk(
  key: string,
  nowMs = Date.now(),
  opts?: { allowStale?: boolean }
): Promise<LiveCatalogBundle | null> {
  try {
    const raw = await readFile(filePath(key), "utf8");
    const env = JSON.parse(raw) as DiskEnvelope;
    if (!env?.bundle || typeof env.expiresAt !== "number") return null;
    if (env.expiresAt <= nowMs && !opts?.allowStale) return null;
    if (!Array.isArray(env.bundle.categories)) {
      return null;
    }
    const m3u = env.bundle.m3uColumns;
    if (
      m3u?.v === 1 &&
      (m3u.namesPack || Array.isArray((m3u as { names?: string[] }).names))
    ) {
      return env.bundle;
    }
    if (!Array.isArray(env.bundle.streams)) {
      return null;
    }
    if (env.bundle.streams.length === LEGACY_TRUNCATED_LIVE_STREAM_COUNT) {
      return null;
    }
    return env.bundle;
  } catch {
    return null;
  }
}

export async function writeLiveCatalogDisk(
  key: string,
  bundle: LiveCatalogBundle,
  ttlSec = XTREAM_CATALOG_CACHE_MAX_AGE_SEC,
  nowMs = Date.now()
): Promise<void> {
  const cols = bundle.m3uColumns;
  if (cols && bundle.streams.length === 0) {
    await writePackedM3uLiveCatalogDisk(key, bundle, ttlSec, nowMs);
    return;
  }
  await writeCatalogDisk(key, bundle, ttlSec, nowMs);
}

async function writePackedM3uLiveCatalogDisk(
  key: string,
  bundle: LiveCatalogBundle,
  ttlSec: number,
  nowMs: number
): Promise<void> {
  const { m3uColumnsToJson } = await import("@/lib/m3u-compact-catalog");
  const cols = bundle.m3uColumns!;
  const dir = cacheRoot();
  await mkdir(dir, { recursive: true });
  const expiresAt = nowMs + Math.max(60, ttlSec) * 1000;
  const fp = filePath(key);
  const columnsJson = m3uColumnsToJson(cols);
  const w = createWriteStream(fp, { encoding: "utf8" });
  w.write(`{"expiresAt":${expiresAt},"bundle":{`);
  w.write(`"categories":${JSON.stringify(bundle.categories)},`);
  w.write(
    `"countByCategoryId":${JSON.stringify(bundle.countByCategoryId ?? {})},`
  );
  w.write(`"streams":[],`);
  if (bundle.streamIdsByCategory) {
    w.write(
      `"streamIdsByCategory":${JSON.stringify(bundle.streamIdsByCategory)},`
    );
  }
  w.write(
    `"m3uStreamUrlPrefix":${JSON.stringify(bundle.m3uStreamUrlPrefix ?? cols.m3uStreamUrlPrefix)},`
  );
  w.write(`"m3uColumns":${columnsJson}}}`);
  w.end();
  await finished(w);
}

type GenericEnvelope<T> = { expiresAt: number; bundle: T };

export function catalogDiskKey(
  kind: "live" | "vod" | "series",
  creds: { server: string; username: string; password: string }
): string {
  return `${kind}-${liveCatalogDiskKey(creds)}`;
}

export async function readCatalogDisk<T>(
  key: string,
  nowMs = Date.now(),
  opts?: { allowStale?: boolean }
): Promise<T | null> {
  try {
    const raw = await readFile(filePath(key), "utf8");
    const env = JSON.parse(raw) as GenericEnvelope<T>;
    if (!env?.bundle || typeof env.expiresAt !== "number") return null;
    if (env.expiresAt <= nowMs && !opts?.allowStale) return null;
    return env.bundle;
  } catch {
    return null;
  }
}

export async function writeCatalogDisk<T>(
  key: string,
  bundle: T,
  ttlSec = XTREAM_CATALOG_CACHE_MAX_AGE_SEC,
  nowMs = Date.now()
): Promise<void> {
  const dir = cacheRoot();
  await mkdir(dir, { recursive: true });
  const envelope: GenericEnvelope<T> = {
    expiresAt: nowMs + Math.max(60, ttlSec) * 1000,
    bundle,
  };
  await writeFile(filePath(key), JSON.stringify(envelope), "utf8");
}
