import type { CategoryVisibilityKind } from "@/lib/category-visibility";

/**
 * Cloud sync for the Settings → Category visibility picks, stored per Stream
 * user + Xtream login (`server|username`), like favorites and watch state.
 *
 * Wire shape, per kind:
 *   - key absent  → the server has never been told (a device may migrate up)
 *   - `null`      → saved on purpose as "show every category"
 *   - `string[]`  → only these category ids are shown
 */
export const CATEGORY_VISIBILITY_KINDS: readonly CategoryVisibilityKind[] = [
  "live",
  "movies",
  "series",
];

/** A provider lists a few hundred categories; this only stops abuse. */
export const MAX_SYNCED_CATEGORY_IDS = 5000;
const MAX_CATEGORY_ID_LENGTH = 64;

export type SyncedVisibilityValue = string[] | null;
export type SyncedCategoryVisibility = Partial<
  Record<CategoryVisibilityKind, SyncedVisibilityValue>
>;
/** Local view: undefined = no filter (show all). */
export type LocalCategoryVisibility = Record<
  CategoryVisibilityKind,
  string[] | undefined
>;

function sanitizeIds(raw: unknown): string[] | null {
  if (!Array.isArray(raw)) return null;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const v of raw) {
    if (typeof v !== "string" && typeof v !== "number") continue;
    const id = String(v).trim();
    if (!id || id.length > MAX_CATEGORY_ID_LENGTH || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
    if (out.length >= MAX_SYNCED_CATEGORY_IDS) break;
  }
  return out.length > 0 ? out : null;
}

/**
 * Clean untrusted JSON (request body or stored column) into the wire shape.
 * Unknown kinds and malformed values are dropped; an empty list means "show all".
 */
export function sanitizeSyncedCategoryVisibility(
  raw: unknown
): SyncedCategoryVisibility {
  const out: SyncedCategoryVisibility = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  const src = raw as Record<string, unknown>;
  for (const kind of CATEGORY_VISIBILITY_KINDS) {
    if (!(kind in src)) continue;
    const v = src[kind];
    if (v === null) out[kind] = null;
    else if (Array.isArray(v)) out[kind] = sanitizeIds(v);
  }
  return out;
}

/** Apply an incoming per-kind patch onto what is stored. Kinds not sent are kept. */
export function mergeSyncedCategoryVisibility(
  stored: SyncedCategoryVisibility,
  incoming: SyncedCategoryVisibility
): SyncedCategoryVisibility {
  return { ...stored, ...incoming };
}

export function visibilityIdsEqual(
  a: string[] | undefined | null,
  b: string[] | undefined | null
): boolean {
  const x = a ?? [];
  const y = b ?? [];
  if (x.length !== y.length) return false;
  const set = new Set(x);
  return y.every((id) => set.has(id));
}

export type CategoryVisibilityPullPlan = {
  /** Server value wins: set these locally (undefined = show all). */
  apply: Partial<Record<CategoryVisibilityKind, string[] | undefined>>;
  /** Send these up: local picks the server has never seen, or unsent edits. */
  push: SyncedCategoryVisibility;
};

/**
 * Decide what to do after loading the server copy.
 * - kind with an unsent local edit (`pending`): keep local, push it
 * - server has a value: it wins
 * - server has none, this device has one: migrate it up
 */
export function planCategoryVisibilityPull(
  local: LocalCategoryVisibility,
  remote: SyncedCategoryVisibility,
  pending: ReadonlySet<CategoryVisibilityKind> = new Set()
): CategoryVisibilityPullPlan {
  const apply: CategoryVisibilityPullPlan["apply"] = {};
  const push: SyncedCategoryVisibility = {};
  for (const kind of CATEGORY_VISIBILITY_KINDS) {
    const mine = local[kind];
    if (pending.has(kind)) {
      push[kind] = mine && mine.length > 0 ? mine : null;
      continue;
    }
    const theirs = remote[kind];
    if (theirs !== undefined) {
      const next = theirs && theirs.length > 0 ? theirs : undefined;
      if (!visibilityIdsEqual(mine, next)) apply[kind] = next;
    } else if (mine && mine.length > 0) {
      push[kind] = mine;
    }
  }
  return { apply, push };
}
