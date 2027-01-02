import { createHash } from "node:crypto";
import { readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { isXtreamCatalogCacheAction } from "@/lib/xtream-catalog-cache";
import { isXtreamEpgAction } from "@/lib/xtream-epg-actions";
import { processSingleton } from "@/lib/process-singleton";
import { normalizeServer } from "@/lib/utils";

type Entry = { body: string; expiresAt: number; bytes: number };

type UpstreamStore = {
  map: Map<string, Entry>;
  totalBytes: number;
  instanceId: string;
};

function upstreamBodyDiskRoot(): string {
  return (
    process.env.XTREAM_UPSTREAM_BODY_CACHE_DIR?.trim() ||
    path.join(
      process.env.XTREAM_CACHE_DIR?.trim() ||
        path.join(process.cwd(), ".cache", "xtream-catalog"),
      "upstream-bodies"
    )
  );
}

/** Remove duplicate catalog spill files from older builds (not used for catalog bodies). */
function cleanupOrphanUpstreamBodyFiles(): void {
  try {
    const root = upstreamBodyDiskRoot();
    for (const name of readdirSync(root)) {
      if (!name.endsWith(".body")) continue;
      try {
        unlinkSync(path.join(root, name));
      } catch {
        /* ignore */
      }
    }
  } catch {
    /* no dir */
  }
}

const store = processSingleton<UpstreamStore>("xtream-upstream-cache", () => {
  cleanupOrphanUpstreamBodyFiles();
  return {
    map: new Map<string, Entry>(),
    totalBytes: 0,
    instanceId: createHash("sha256")
      .update(`${process.pid}-${Date.now()}-${Math.random()}`)
      .digest("hex")
      .slice(0, 16),
  };
});

/** EPG + series_info JSON only; catalog lists use catalog disk cache. */
export const XTREAM_UPSTREAM_MAX_CACHE_BYTES = 16 * 1024 * 1024;
const MAX_BODY_BYTES = 2 * 1024 * 1024;

const EPG_TTL_MS = Math.max(
  30_000,
  Math.min(
    300_000,
    parseInt(process.env.XTREAM_EPG_CACHE_TTL_SEC || "90", 10) * 1000 || 90_000
  )
);

const SERIES_INFO_TTL_MS = Math.max(
  60_000,
  Math.min(
    900_000,
    parseInt(process.env.XTREAM_SERIES_INFO_CACHE_TTL_SEC || "300", 10) *
      1000 || 300_000
  )
);

export function xtreamUpstreamCacheInstanceId(): string {
  return store.instanceId;
}

export function xtreamUpstreamCacheKey(
  creds: { server: string; username: string; password: string },
  params: Record<string, string>
): string {
  const sorted = Object.keys(params)
    .sort()
    .map((k) => `${k}=${params[k]}`)
    .join("&");
  const raw = `${normalizeServer(creds.server)}\x1f${creds.username.trim()}\x1f${creds.password}\x1f${sorted}`;
  return createHash("sha256").update(raw).digest("hex");
}

export function isXtreamSeriesInfoCacheAction(
  action: string | null | undefined
): boolean {
  return action === "get_series_info";
}

function ttlForAction(action: string | null): number | null {
  if (action && isXtreamSeriesInfoCacheAction(action)) return SERIES_INFO_TTL_MS;
  if (action && isXtreamEpgAction(action)) return EPG_TTL_MS;
  return null;
}

function bodyBytes(body: string): number {
  return body.length * 2;
}

function purgeExpired(map: Map<string, Entry>, nowMs: number): void {
  for (const [k, v] of map) {
    if (v.expiresAt <= nowMs) {
      store.totalBytes -= v.bytes;
      map.delete(k);
    }
  }
}

function evictOldest(map: Map<string, Entry>): void {
  let victim: [string, Entry] | undefined;
  for (const row of map) {
    if (!victim || row[1].expiresAt < victim[1].expiresAt) victim = row;
  }
  if (!victim) return;
  store.totalBytes -= victim[1].bytes;
  map.delete(victim[0]);
}

function trimToByteBudget(map: Map<string, Entry>): void {
  while (store.totalBytes > XTREAM_UPSTREAM_MAX_CACHE_BYTES && map.size > 0) {
    evictOldest(map);
  }
}

export function getXtreamUpstreamCached(
  key: string,
  nowMs = Date.now()
): string | null {
  const map = store.map;
  purgeExpired(map, nowMs);
  const hit = map.get(key);
  if (!hit) return null;
  if (hit.expiresAt <= nowMs) {
    store.totalBytes -= hit.bytes;
    map.delete(key);
    return null;
  }
  return hit.body;
}

export function setXtreamUpstreamCached(
  key: string,
  body: string,
  action: string | null,
  nowMs = Date.now()
): void {
  const ttl = ttlForAction(action);
  if (ttl == null) return;
  if (action && isXtreamCatalogCacheAction(action)) return;
  if (body.length > MAX_BODY_BYTES) return;

  const map = store.map;
  purgeExpired(map, nowMs);

  const bytes = bodyBytes(body);
  const prev = map.get(key);
  if (prev) {
    store.totalBytes -= prev.bytes;
    map.delete(key);
  }

  const expiresAt = nowMs + ttl;
  map.set(key, { body, expiresAt, bytes });
  store.totalBytes += bytes;
  trimToByteBudget(map);
}

export function clearXtreamUpstreamCache(): void {
  store.map.clear();
  store.totalBytes = 0;
}

export function xtreamUpstreamCacheSizeForTests(): number {
  return store.map.size;
}

export function xtreamUpstreamCacheBytesForTests(): number {
  return store.totalBytes;
}

export function upstreamBodyDiskFileCountForTests(): number {
  try {
    return readdirSync(upstreamBodyDiskRoot()).filter((n) => n.endsWith(".body"))
      .length;
  } catch {
    return 0;
  }
}