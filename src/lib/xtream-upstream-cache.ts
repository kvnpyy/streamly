import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { isXtreamCatalogCacheAction } from "@/lib/xtream-catalog-cache";
import { XTREAM_CATALOG_CACHE_MAX_AGE_SEC } from "@/lib/xtream-catalog-cache";
import { isXtreamEpgAction } from "@/lib/xtream-epg-actions";
import { processSingleton } from "@/lib/process-singleton";
import { normalizeServer } from "@/lib/utils";

type Entry = { body?: string; diskPath?: string; expiresAt: number };

type UpstreamStore = {
  map: Map<string, Entry>;
  instanceId: string;
};

const store = processSingleton<UpstreamStore>("xtream-upstream-cache", () => ({
  map: new Map<string, Entry>(),
  instanceId: createHash("sha256")
    .update(`${process.pid}-${Date.now()}-${Math.random()}`)
    .digest("hex")
    .slice(0, 16),
}));

const MAX_ENTRIES = 96;
/** Skip caching huge upstream bodies in the heap (disk still used for catalog actions). */
const MAX_BODY_BYTES = 12 * 1024 * 1024;

const EPG_TTL_MS = Math.max(
  30_000,
  Math.min(
    300_000,
    parseInt(process.env.XTREAM_EPG_CACHE_TTL_SEC || "90", 10) * 1000 || 90_000
  )
);

const CATALOG_TTL_MS =
  Math.max(
    60,
    parseInt(process.env.XTREAM_UPSTREAM_CACHE_TTL_SEC || "", 10) ||
      XTREAM_CATALOG_CACHE_MAX_AGE_SEC
  ) * 1000;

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

function bodyDiskPath(key: string): string {
  return path.join(upstreamBodyDiskRoot(), `${key}.body`);
}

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

const SERIES_INFO_TTL_MS = Math.max(
  60_000,
  Math.min(
    900_000,
    parseInt(process.env.XTREAM_SERIES_INFO_CACHE_TTL_SEC || "300", 10) *
      1000 || 300_000
  )
);

export function isXtreamSeriesInfoCacheAction(
  action: string | null | undefined
): boolean {
  return action === "get_series_info";
}

function ttlForAction(action: string | null): number | null {
  if (action && isXtreamSeriesInfoCacheAction(action)) return SERIES_INFO_TTL_MS;
  if (action && isXtreamCatalogCacheAction(action)) return CATALOG_TTL_MS;
  if (action && isXtreamEpgAction(action)) return EPG_TTL_MS;
  return null;
}

function readBodyFromDisk(diskPath: string): string | null {
  try {
    return readFileSync(diskPath, "utf8");
  } catch {
    return null;
  }
}

export function getXtreamUpstreamCached(
  key: string,
  nowMs = Date.now()
): string | null {
  const hit = store.map.get(key);
  if (!hit || hit.expiresAt <= nowMs) {
    if (hit) store.map.delete(key);
    return null;
  }
  if (hit.body) return hit.body;
  if (hit.diskPath) return readBodyFromDisk(hit.diskPath);
  return null;
}

export function setXtreamUpstreamCached(
  key: string,
  body: string,
  action: string | null,
  nowMs = Date.now()
): void {
  const ttl = ttlForAction(action);
  if (ttl == null) return;
  if (body.length > MAX_BODY_BYTES && !isXtreamCatalogCacheAction(action)) return;

  const map = store.map;
  if (map.size >= MAX_ENTRIES) {
    for (const [k, v] of map) {
      if (v.expiresAt <= nowMs) map.delete(k);
    }
    if (map.size >= MAX_ENTRIES) {
      const first = map.keys().next().value;
      if (first) map.delete(first);
    }
  }

  const expiresAt = nowMs + ttl;
  if (isXtreamCatalogCacheAction(action)) {
    const diskPath = bodyDiskPath(key);
    try {
      mkdirSync(upstreamBodyDiskRoot(), { recursive: true });
      writeFileSync(diskPath, body, "utf8");
      map.set(key, { diskPath, expiresAt });
    } catch {
      /* skip disk cache */
    }
    return;
  }

  map.set(key, { body, expiresAt });
}

export function clearXtreamUpstreamCache(): void {
  store.map.clear();
}

export function xtreamUpstreamCacheSizeForTests(): number {
  return store.map.size;
}