import { safeLocalStorage } from "@/lib/safe-web-storage";

export const EMBED_CHALLENGED_STORAGE_KEY = "streamly_embed_challenged_v1";

export const EMBED_CHALLENGED_TTL_MS = 7 * 24 * 60 * 60 * 1000;

type ChallengedMap = Record<string, number>;

type ReadStorage = Pick<Storage, "getItem">;
type WriteStorage = Pick<Storage, "getItem" | "setItem">;

function readMap(storage: ReadStorage): ChallengedMap {
  try {
    const raw = storage.getItem(EMBED_CHALLENGED_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    const out: ChallengedMap = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof k !== "string" || !k || k.length > 128) continue;
      if (typeof v === "number" && Number.isFinite(v)) out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

function writeMap(storage: WriteStorage, map: ChallengedMap): void {
  try {
    storage.setItem(EMBED_CHALLENGED_STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore quota / privacy */
  }
}

export function pruneEmbedChallengedMap(
  map: ChallengedMap,
  nowMs: number
): ChallengedMap {
  const out: ChallengedMap = {};
  for (const [id, exp] of Object.entries(map)) {
    if (exp > nowMs) out[id] = exp;
  }
  return out;
}

export function isEmbedSourceChallenged(
  sourceId: string | null | undefined,
  storage: ReadStorage = safeLocalStorage,
  nowMs: number = Date.now()
): boolean {
  if (!sourceId) return false;
  const map = pruneEmbedChallengedMap(readMap(storage), nowMs);
  const exp = map[sourceId];
  return typeof exp === "number" && exp > nowMs;
}

export function markEmbedSourceChallenged(
  sourceId: string,
  storage: WriteStorage = safeLocalStorage,
  nowMs: number = Date.now(),
  ttlMs: number = EMBED_CHALLENGED_TTL_MS
): void {
  if (!sourceId || sourceId.length > 128) return;
  const map = pruneEmbedChallengedMap(readMap(storage), nowMs);
  map[sourceId] = nowMs + Math.max(60_000, ttlMs);
  writeMap(storage, map);
}

export function clearEmbedSourceChallenged(
  sourceId: string,
  storage: WriteStorage = safeLocalStorage,
  nowMs: number = Date.now()
): void {
  if (!sourceId) return;
  const map = pruneEmbedChallengedMap(readMap(storage), nowMs);
  delete map[sourceId];
  writeMap(storage, map);
}

export function readEmbedChallengedMap(
  storage: ReadStorage = safeLocalStorage,
  nowMs: number = Date.now()
): ChallengedMap {
  return pruneEmbedChallengedMap(readMap(storage), nowMs);
}