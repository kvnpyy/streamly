/**
 * EPG "now playing" title cache — hot in-memory layer + IndexedDB persistence.
 * Avoids synchronous JSON.parse of huge localStorage blobs on Library first paint.
 */

import { isEpgTitleCacheFresh } from "@/lib/epg-cache-fresh";
import { EPG_CACHE_TTL_MS } from "@/lib/epg-constants";
import { scheduleWhenIdle } from "@/lib/defer-idle";
import { isLibraryHomePath } from "@/lib/home-route";
import {
  idbForEachBatch,
  idbPutEntries,
  isIndexedDbAvailable,
  migrateLegacyLocalStorageEpg,
  type EpgCacheEntry,
} from "@/lib/epg-idb";

export { EPG_CACHE_TTL_MS } from "@/lib/epg-constants";
const FLUSH_MS = 800;
const MEMORY_MAX_KEYS = 5_000;
const IDB_HYDRATE_BATCH = 400;

type Store = Record<string, EpgCacheEntry>;

let memory: Store | null = null;
let diskHydrateStarted = false;
let hydratePromise: Promise<void> | null = null;
let flushTimer: ReturnType<typeof setTimeout> | null = null;
const dirtyKeys = new Set<string>();
/** Avoid scanning 5k+ keys on every trending poll. */
const accountTitleCounts = new Map<string, number>();

function accountPrefix(server: string, username: string): string {
  return `${server}|${username}|`;
}

function recomputeAccountCount(prefix: string, store: Store, now = Date.now()): number {
  let count = 0;
  for (const [k, entry] of Object.entries(store)) {
    if (!k.startsWith(prefix)) continue;
    if (!isEpgTitleCacheFresh(entry, now)) continue;
    count++;
  }
  accountTitleCounts.set(prefix, count);
  return count;
}

function cacheKey(server: string, username: string, streamId: number): string {
  return `${server}|${username}|${streamId}`;
}

function pruneExpired(store: Store, now = Date.now()): void {
  for (const k of Object.keys(store)) {
    if (!isEpgTitleCacheFresh(store[k]!, now)) delete store[k];
  }
}

function trimMemory(store: Store): void {
  const keys = Object.keys(store);
  if (keys.length <= MEMORY_MAX_KEYS) return;
  keys.sort((a, b) => store[a]!.at - store[b]!.at);
  const drop = keys.length - MEMORY_MAX_KEYS;
  for (let i = 0; i < drop; i++) delete store[keys[i]!];
}

function ensureMemory(): Store {
  if (!memory) {
    memory = {};
    scheduleDiskHydrate();
  }
  return memory;
}

async function hydrateFromDisk(): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  try {
    await migrateLegacyLocalStorageEpg();
    await idbForEachBatch(IDB_HYDRATE_BATCH, async (batch) => {
      if (!memory) memory = {};
      const now = Date.now();
      for (const [k, entry] of batch) {
        if (isEpgTitleCacheFresh(entry, now)) {
          memory[k] = entry;
        }
      }
      pruneExpired(memory, now);
      trimMemory(memory);
    });
    accountTitleCounts.clear();
  } catch {
    /* idb blocked / private mode */
  }
}

/** Hydrate memory from IndexedDB (and migrate legacy LS once) off the critical path. */
function scheduleDiskHydrate(): void {
  if (diskHydrateStarted || typeof window === "undefined") return;
  diskHydrateStarted = true;
  const deferMs = isLibraryHomePath(window.location.pathname) ? 12_000 : 600;
  scheduleWhenIdle(() => {
    void whenEpgLocalCacheHydrated();
  }, deferMs);
}

/**
 * Resolves once IndexedDB titles are merged into memory (or IDB is unavailable).
 * Await before server calls that need browser EPG hints.
 */
export function whenEpgLocalCacheHydrated(): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve();
  ensureMemory();
  if (!hydratePromise) {
    hydratePromise = hydrateFromDisk();
  }
  return hydratePromise;
}

function scheduleFlush(): void {
  if (typeof window === "undefined" || !isIndexedDbAvailable()) return;
  if (flushTimer) return;
  flushTimer = setTimeout(() => {
    flushTimer = null;
    if (!memory || dirtyKeys.size === 0) return;
    const batch: Array<[string, EpgCacheEntry]> = [];
    for (const k of dirtyKeys) {
      const row = memory[k];
      if (row) batch.push([k, row]);
    }
    dirtyKeys.clear();
    void idbPutEntries(batch).catch(() => {});
  }, FLUSH_MS);
}

export type EpgTitleCacheWrite = {
  streamId: number;
  title: string;
  at?: number;
  endSec?: number;
};

function touchEntry(
  server: string,
  username: string,
  streamId: number,
  title: string,
  opts?: { at?: number; endSec?: number }
): void {
  const store = ensureMemory();
  const k = cacheKey(server, username, streamId);
  const had = store[k] != null;
  const prev = store[k];
  store[k] = {
    title,
    at: opts?.at ?? prev?.at ?? Date.now(),
    endSec: opts?.endSec ?? prev?.endSec,
  };
  dirtyKeys.add(k);
  trimMemory(store);
  scheduleFlush();
  const prefix = accountPrefix(server, username);
  if (!had) {
    accountTitleCounts.set(prefix, (accountTitleCounts.get(prefix) ?? 0) + 1);
  }
}

/** Read a cached title from the hot memory layer (null until hydrated). */
export function getCachedEpgTitle(
  server: string,
  username: string,
  streamId: number
): string | null {
  const entry = getCachedEpgEntry(server, username, streamId);
  return entry?.title ?? null;
}

export function getCachedEpgEntry(
  server: string,
  username: string,
  streamId: number
): EpgCacheEntry | null {
  const store = ensureMemory();
  const entry = store[cacheKey(server, username, streamId)];
  if (!entry) return null;
  if (!isEpgTitleCacheFresh(entry)) return null;
  return entry;
}

export function setCachedEpgTitle(
  server: string,
  username: string,
  streamId: number,
  title: string,
  opts?: { endSec?: number }
): void {
  touchEntry(server, username, streamId, title, opts);
}

export function setCachedEpgTitlesBatch(
  server: string,
  username: string,
  entries: EpgTitleCacheWrite[]
): void {
  if (!entries.length) return;
  const store = ensureMemory();
  const now = Date.now();
  for (const { streamId, title, at, endSec } of entries) {
    const k = cacheKey(server, username, streamId);
    const prev = store[k];
    store[k] = {
      title,
      at: at ?? prev?.at ?? now,
      endSec: endSec ?? prev?.endSec,
    };
    dirtyKeys.add(k);
  }
  pruneExpired(store, now);
  trimMemory(store);
  scheduleFlush();
  accountTitleCounts.delete(accountPrefix(server, username));
}

export function getBulkCachedEpgTitles(
  server: string,
  username: string,
  streamIds: number[]
): Map<number, string> {
  const store = ensureMemory();
  const now = Date.now();
  const result = new Map<number, string>();
  for (const id of streamIds) {
    const entry = store[cacheKey(server, username, id)];
    if (entry && isEpgTitleCacheFresh(entry, now)) {
      result.set(id, entry.title);
    }
  }
  return result;
}

export function getCachedEpgKnownIds(
  server: string,
  username: string,
  streamIds: number[]
): Set<number> {
  const store = ensureMemory();
  const now = Date.now();
  const known = new Set<number>();
  for (const id of streamIds) {
    const entry = store[cacheKey(server, username, id)];
    if (entry && isEpgTitleCacheFresh(entry, now)) known.add(id);
  }
  return known;
}

/** Recent browser EPG titles for this account (for server trending merge). */
export function countCachedEpgTitlesForAccount(
  server: string,
  username: string
): number {
  const store = ensureMemory();
  const prefix = accountPrefix(server, username);
  const cached = accountTitleCounts.get(prefix);
  if (cached !== undefined) return cached;
  return recomputeAccountCount(prefix, store);
}

export function listCachedEpgTitlesForAccount(
  server: string,
  username: string,
  maxEntries = 600
): Array<{ streamId: number; title: string; at: number; endSec?: number }> {
  const store = ensureMemory();
  const prefix = `${server}|${username}|`;
  const now = Date.now();
  const rows: Array<{
    streamId: number;
    title: string;
    at: number;
    endSec?: number;
  }> = [];

  for (const [k, entry] of Object.entries(store)) {
    if (!k.startsWith(prefix)) continue;
    if (!isEpgTitleCacheFresh(entry, now)) continue;
    const streamId = Number(k.slice(prefix.length));
    if (!Number.isFinite(streamId) || streamId <= 0) continue;
    rows.push({
      streamId,
      title: entry.title,
      at: entry.at,
      endSec: entry.endSec,
    });
  }

  rows.sort((a, b) => b.at - a.at);
  return rows.slice(0, maxEntries);
}
