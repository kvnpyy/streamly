import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Category, LiveStream } from "@/lib/xtream-types";
import { XTREAM_CATALOG_CACHE_MAX_AGE_SEC } from "@/lib/xtream-catalog-cache";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { iptvPlaylistCacheKey } from "@/lib/iptv-playlist-cache-key";
import {
  decodeM3uCatalogDiskFile,
  encodeM3uCatalogDiskFile,
} from "@/lib/m3u-column-binary";
import { normalizeM3uColumnsFromDisk } from "@/lib/m3u-compact-catalog";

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

function jsonFilePath(key: string): string {
  return path.join(cacheRoot(), `${key}.json`);
}

function m3uBinFilePath(key: string): string {
  return path.join(cacheRoot(), `${key}.m3ubin`);
}

async function readLegacyJsonM3uBundle(
  key: string,
  nowMs: number,
  opts?: { allowStale?: boolean }
): Promise<LiveCatalogBundle | null> {
  try {
    const raw = await readFile(jsonFilePath(key), "utf8");
    const env = JSON.parse(raw) as DiskEnvelope;
    if (!env?.bundle || typeof env.expiresAt !== "number") return null;
    if (env.expiresAt <= nowMs && !opts?.allowStale) return null;
    if (!Array.isArray(env.bundle.categories)) {
      return null;
    }
    const m3u = env.bundle.m3uColumns as
      | (import("@/lib/m3u-compact-catalog").M3uCatalogColumnsV1 & {
          namesPack?: string;
        })
      | { v: 1; namesPack?: string }
      | undefined;
    if (m3u && "v" in m3u && m3u.v === 1 && "namesPack" in m3u) {
      const cols = normalizeM3uColumnsFromDisk(
        m3u as Parameters<typeof normalizeM3uColumnsFromDisk>[0]
      );
      if (cols) {
        return {
          categories: cols.categories,
          streams: [],
          countByCategoryId: cols.countByCategoryId,
          m3uStreamUrlPrefix: cols.m3uStreamUrlPrefix,
          m3uColumns: cols,
        };
      }
    }
    if (m3u && m3u.v === 2) {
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

export async function readLiveCatalogDisk(
  key: string,
  nowMs = Date.now(),
  opts?: { allowStale?: boolean }
): Promise<LiveCatalogBundle | null> {
  try {
    const bin = await readFile(m3uBinFilePath(key));
    const decoded = decodeM3uCatalogDiskFile(bin, nowMs, opts);
    if (decoded) {
      const { columns, countByCategoryId } = decoded;
      return {
        categories: columns.categories,
        streams: [],
        countByCategoryId,
        m3uStreamUrlPrefix: columns.m3uStreamUrlPrefix,
        m3uColumns: columns,
      };
    }
  } catch {
    // fall through to legacy JSON
  }
  return readLegacyJsonM3uBundle(key, nowMs, opts);
}

/** Remove on-disk live catalog for a cache key (`.m3ubin` and legacy `.json`). */
export async function deleteLiveCatalogDiskFiles(key: string): Promise<void> {
  await Promise.allSettled([
    unlink(m3uBinFilePath(key)).catch(() => {}),
    unlink(jsonFilePath(key)).catch(() => {}),
  ]);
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
  const cols = bundle.m3uColumns!;
  const dir = cacheRoot();
  await mkdir(dir, { recursive: true });
  const expiresAt = nowMs + Math.max(60, ttlSec) * 1000;
  const file = encodeM3uCatalogDiskFile(
    cols,
    expiresAt,
    bundle.countByCategoryId ?? cols.countByCategoryId
  );
  await writeFile(m3uBinFilePath(key), file);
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
    const raw = await readFile(jsonFilePath(key), "utf8");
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
  await writeFile(jsonFilePath(key), JSON.stringify(envelope), "utf8");
}