import { createHash } from "node:crypto";
import { readdirSync, unlinkSync } from "node:fs";
import path from "node:path";
import { isXtreamCatalogCacheAction } from "@/lib/xtream-catalog-cache";
import { XTREAM_CATALOG_CACHE_MAX_AGE_SEC } from "@/lib/xtream-catalog-cache";
import { isXtreamEpgAction } from "@/lib/xtream-epg-actions";
import { processSingleton } from "@/lib/process-singleton";
import { normalizeServer } from "@/lib/utils";

type Entry = { body: string; expiresAt: number };

type UpstreamStore = {
  map: Map<string, Entry>;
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
    instanceId: createHash("sha256")
      .update(`${process.pid}-${Date.now()}-${Math.random()}`)
      .digest("hex")
      .slice(0, 16),
  };
});

const MAX_ENTRIES = 96;
/** Skip caching huge upstream bodies in RAM (catalog lists use catalog disk cache). */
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

function evictOneIfFull(map: Map<string, Entry>, nowMs: number): void {
  for (const [k, v] of map) {
    if (v.expiresAt <= nowMs) map.delete(k);
  }
  if (map.size >= MAX_ENTRIES) {
    const first = map.keys().next().value;
    if (first) map.delete(first);
  }
}

export function getXtreamUpstreamCached(
  key: string,
  nowMs = Date.now()
): string | null {
  const map = store.map;
  const hit = map.get(key);
  if (!hit || hit.expiresAt <= nowMs) {
    if (hit) map.delete(key);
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
  if (body.length > MAX_BODY_BYTES) return;

  const map = store.map;
  evictOneIfFull(map, nowMs);

  const expiresAt = nowMs + ttl;
  /** Catalog JSON is persisted via catalog disk cache — do not spill duplicate bodies to disk. */
  map.set(key, { body, expiresAt });
}

export function clearXtreamUpstreamCache(): void {
  store.map.clear();
}

export function xtreamUpstreamCacheSizeForTests(): number {
  return store.map.size;
}

export function upstreamBodyDiskFileCountForTests(): number {
  try {
    return readdirSync(upstreamBodyDiskRoot()).filter((n) => n.endsWith(".body"))
      .length;
  } catch {
    return 0;
  }
}