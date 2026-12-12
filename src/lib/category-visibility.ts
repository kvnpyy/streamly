import type { Category } from "@/lib/xtream-types";
import type { BrowsePrefs } from "@/store/preferences";

export type CategoryVisibilityKind = "live" | "movies" | "series";

const PREF_KEY: Record<
  CategoryVisibilityKind,
  keyof Pick<
    BrowsePrefs,
    | "liveVisibleCategoryIds"
    | "moviesVisibleCategoryIds"
    | "seriesVisibleCategoryIds"
  >
> = {
  live: "liveVisibleCategoryIds",
  movies: "moviesVisibleCategoryIds",
  series: "seriesVisibleCategoryIds",
};

/** Empty / missing → show every category (no filter). */
export function normalizeVisibleCategoryIds(
  ids: unknown
): string[] | undefined {
  if (!Array.isArray(ids) || ids.length === 0) return undefined;
  const out: string[] = [];
  const seen = new Set<string>();
  for (const raw of ids) {
    if (typeof raw !== "string" && typeof raw !== "number") continue;
    const id = String(raw).trim();
    if (!id || seen.has(id)) continue;
    seen.add(id);
    out.push(id);
  }
  return out.length > 0 ? out : undefined;
}

export function getVisibleCategoryIds(
  prefs: BrowsePrefs | undefined,
  kind: CategoryVisibilityKind
): string[] | undefined {
  return normalizeVisibleCategoryIds(prefs?.[PREF_KEY[kind]]);
}

/**
 * When `visibleIds` is set, keep only those category_ids (provider order preserved).
 * Missing IDs are ignored; empty/undefined means show all.
 */
export function filterCategoriesByVisibility(
  categories: Category[],
  visibleIds: string[] | undefined
): Category[] {
  const allow = normalizeVisibleCategoryIds(visibleIds);
  if (!allow) return categories;
  const set = new Set(allow);
  return categories.filter((c) => set.has(String(c.category_id)));
}

export function categoryVisibilityPrefKey(
  kind: CategoryVisibilityKind
): keyof BrowsePrefs {
  return PREF_KEY[kind];
}


/** Lowercase, strip accents and punctuation noise so "|EU| DAZN" matches "eu dazn". */
function foldForSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/**
 * Filter a category list by a typed query. Every word must appear somewhere in
 * the name (any order), ignoring case, accents and symbols like | [ ] -.
 * An empty query returns the list unchanged.
 */
export function filterCategoriesBySearch(
  categories: Category[],
  query: string
): Category[] {
  const words = foldForSearch(query).split(" ").filter(Boolean);
  if (words.length === 0) return categories;
  return categories.filter((c) => {
    const name = foldForSearch(c.category_name);
    return words.every((w) => name.includes(w));
  });
}

/**
 * The set of ids the picker shows as checked.
 * - saved filter: exactly the saved ids
 * - no filter, not cleared: everything (that is what "show all" means)
 * - no filter, cleared in the UI: nothing (a draft until the first pick)
 */
export function effectiveCategorySelection(
  allIds: string[],
  savedIds: string[] | undefined,
  cleared: boolean
): Set<string> {
  const saved = normalizeVisibleCategoryIds(savedIds);
  if (saved) return new Set(saved);
  return cleared ? new Set() : new Set(allIds);
}

export type CategorySelectionCommit = {
  /** Ids to persist; undefined = no filter (show everything). */
  ids: string[] | undefined;
  /** True when the user emptied the selection: UI shows an empty draft. */
  cleared: boolean;
};

/**
 * Turn a selection into what gets saved. An empty selection cannot be saved
 * (empty means "show all"), so it is kept as a draft in the UI instead. A
 * selection covering every listed category is the same as no filter. Selected
 * ids that are not in the current list are kept.
 */
export function commitCategorySelection(
  allIds: string[],
  selection: Set<string>
): CategorySelectionCommit {
  if (selection.size === 0) return { ids: undefined, cleared: true };
  if (allIds.every((id) => selection.has(id))) {
    return { ids: undefined, cleared: false };
  }
  const listed = new Set(allIds);
  const ids = allIds.filter((id) => selection.has(id));
  for (const id of selection) if (!listed.has(id)) ids.push(id);
  return { ids, cleared: false };
}

/** Select or clear exactly the given (visible) ids, leaving the rest alone. */
export function applyBulkCategorySelection(
  selection: Set<string>,
  visibleIds: string[],
  mode: "select" | "clear"
): Set<string> {
  const next = new Set(selection);
  for (const id of visibleIds) {
    if (mode === "select") next.add(id);
    else next.delete(id);
  }
  return next;
}

export function toggleCategorySelection(
  selection: Set<string>,
  id: string
): Set<string> {
  const next = new Set(selection);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return next;
}

