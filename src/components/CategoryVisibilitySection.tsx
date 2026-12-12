"use client";
import { formatCategoryLabel } from "@/lib/category-label";

import type { Category } from "@/lib/xtream-types";
import {
  applyBulkCategorySelection,
  categoryVisibilityPrefKey,
  commitCategorySelection,
  effectiveCategorySelection,
  filterCategoriesBySearch,
  getVisibleCategoryIds,
  normalizeVisibleCategoryIds,
  toggleCategorySelection,
  type CategoryVisibilityKind,
} from "@/lib/category-visibility";
import { slimLiveCatalogQueryOptions } from "@/lib/live-catalog-query";
import { slimSeriesCatalogQueryOptions } from "@/lib/slim-series-catalog-query";
import { slimVodCatalogQueryOptions } from "@/lib/slim-vod-catalog-query";
import { looksAdult } from "@/lib/utils";
import { browseAccountKey, usePrefs } from "@/store/preferences";
import { useAuth } from "@/store/auth";
import { useQuery } from "@tanstack/react-query";
import { Check, Eye, Loader2, Search, X } from "lucide-react";
import { useCallback, useId, useMemo, useState, type ReactNode } from "react";

type Tab = CategoryVisibilityKind;

function TabButton({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={
        active
          ? "px-3 py-2 rounded-lg bg-(--brand)/20 border border-(--brand)/35 text-xs font-semibold text-(--text)"
          : "px-3 py-2 rounded-lg border border-(--line) bg-(--bg-3) text-xs text-(--text-dim) hover:border-(--line-2) hover:text-(--text)"
      }
    >
      {children}
    </button>
  );
}

const ACTION_BUTTON =
  "min-h-9 px-3 rounded-lg border border-(--line) bg-(--bg-3) text-xs hover:border-(--brand)/35 disabled:opacity-40 disabled:hover:border-(--line)";

/**
 * Settings: limit which Live / Movies / Series categories appear in pickers.
 * Opt-in — empty selection means show all.
 */
export function CategoryVisibilitySection() {
  const creds = useAuth((s) => s.creds);
  const accountKey = useMemo(
    () => (creds ? browseAccountKey(creds) : ""),
    [creds]
  );
  const hideAdult = usePrefs((s) => s.hideAdult);
  const parentalUnlocked = usePrefs((s) => s.parentalUnlocked);
  const browseByAccount = usePrefs((s) => s.browseByAccount);
  const setBrowsePref = usePrefs((s) => s.setBrowsePref);
  const [tab, setTab] = useState<Tab>("live");
  const [search, setSearch] = useState("");
  /** Key of the account+tab the user emptied with "Clear all" (a draft: nothing is saved). */
  const [clearedKey, setClearedKey] = useState<string | null>(null);
  const searchId = useId();

  const liveCatalog = useQuery({
    ...slimLiveCatalogQueryOptions(creds!),
    enabled: !!creds && tab === "live",
  });
  const moviesCatalog = useQuery({
    ...slimVodCatalogQueryOptions(creds!),
    enabled: !!creds && tab === "movies",
  });
  const seriesCatalog = useQuery({
    ...slimSeriesCatalogQueryOptions(creds!),
    enabled: !!creds && tab === "series",
  });

  const rawList: Category[] = useMemo(() => {
    const list =
      tab === "live"
        ? liveCatalog.data?.categories || []
        : tab === "movies"
          ? moviesCatalog.data?.categories || []
          : seriesCatalog.data?.categories || [];
    if (!hideAdult || parentalUnlocked) return list;
    return list.filter((c) => !looksAdult({ category_name: c.category_name }));
  }, [
    tab,
    liveCatalog.data?.categories,
    moviesCatalog.data?.categories,
    seriesCatalog.data?.categories,
    hideAdult,
    parentalUnlocked,
  ]);

  const browsePrefs = browseByAccount[accountKey];
  const selectedIds = useMemo(
    () => getVisibleCategoryIds(browsePrefs, tab) ?? [],
    [browsePrefs, tab]
  );
  const filterActive = selectedIds.length > 0;
  const draftKey = `${accountKey}:${tab}`;
  const cleared = !filterActive && clearedKey === draftKey;

  const loading =
    (tab === "live" && liveCatalog.isLoading) ||
    (tab === "movies" && moviesCatalog.isLoading) ||
    (tab === "series" && seriesCatalog.isLoading);

  const allIds = useMemo(
    () => rawList.map((c) => String(c.category_id)),
    [rawList]
  );
  const selection = useMemo(
    () => effectiveCategorySelection(allIds, selectedIds, cleared),
    [allIds, selectedIds, cleared]
  );
  const visibleList = useMemo(
    () => filterCategoriesBySearch(rawList, search),
    [rawList, search]
  );
  const searching = search.trim().length > 0;

  const persistIds = useCallback(
    (ids: string[] | undefined) => {
      if (!accountKey) return;
      const key = categoryVisibilityPrefKey(tab);
      const normalized = normalizeVisibleCategoryIds(ids);
      setBrowsePref(accountKey, {
        [key]: normalized,
      });
    },
    [accountKey, setBrowsePref, tab]
  );

  /** Save a new selection (same persistence as before: empty/undefined = show all). */
  const commit = useCallback(
    (next: Set<string>) => {
      const { ids, cleared: nowCleared } = commitCategorySelection(allIds, next);
      persistIds(ids);
      setClearedKey(nowCleared ? draftKey : null);
    },
    [allIds, draftKey, persistIds]
  );

  const enableFilter = useCallback(() => {
    // Start with everything currently listed so nothing disappears until the user unchecks.
    persistIds(allIds);
    setClearedKey(null);
  }, [allIds, persistIds]);

  const showAll = useCallback(() => {
    persistIds(undefined);
    setClearedKey(null);
  }, [persistIds]);

  const toggleId = useCallback(
    (id: string) => commit(toggleCategorySelection(selection, id)),
    [commit, selection]
  );

  const bulk = useCallback(
    (mode: "select" | "clear") =>
      commit(
        applyBulkCategorySelection(
          selection,
          visibleList.map((c) => String(c.category_id)),
          mode
        )
      ),
    [commit, selection, visibleList]
  );

  const changeTab = useCallback((next: Tab) => {
    setTab(next);
    setSearch("");
  }, []);

  if (!creds || !accountKey) return null;

  const selectedInList = allIds.filter((id) => selection.has(id)).length;

  return (
    <section className="card p-5">
      <h3 className="text-base font-semibold mb-1 flex items-center gap-2">
        <Eye className="size-4 text-(--brand-2)" />
        Category visibility
      </h3>
      <p className="text-sm text-(--text-dim) mb-4">
        Limit Live, Movies, and Series pickers to categories you actually use for this
        Xtream login. Leave off to show everything from your provider.
      </p>

      <div className="flex flex-wrap gap-2 mb-4">
        <TabButton active={tab === "live"} onClick={() => changeTab("live")}>
          Live TV
        </TabButton>
        <TabButton active={tab === "movies"} onClick={() => changeTab("movies")}>
          Movies
        </TabButton>
        <TabButton active={tab === "series"} onClick={() => changeTab("series")}>
          Series
        </TabButton>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        {filterActive ? (
          <>
            <span className="text-xs text-(--text-dim)">
              Showing {selectedInList} of {rawList.length} categories
            </span>
            <button type="button" onClick={showAll} className={ACTION_BUTTON}>
              Show all (clear filter)
            </button>
          </>
        ) : cleared ? (
          <span className="text-xs text-(--text-dim)">
            Nothing selected. Tick the categories you want. Until you do, everything
            is still shown.
          </span>
        ) : (
          <>
            <span className="text-xs text-(--text-dim)">
              Showing all {rawList.length || "…"} categories
            </span>
            <button
              type="button"
              onClick={enableFilter}
              disabled={rawList.length === 0 || loading}
              className="min-h-9 px-3 rounded-lg border border-(--brand)/35 bg-(--brand)/15 text-xs font-medium text-(--text) hover:bg-(--brand)/25 disabled:opacity-40"
            >
              Choose which to show
            </button>
          </>
        )}
      </div>

      {rawList.length > 0 ? (
        <div className="mb-3 space-y-2">
          <div className="relative">
            <label htmlFor={searchId} className="sr-only">
              Search categories
            </label>
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-(--text-muted)"
              aria-hidden
            />
            <input
              id={searchId}
              type="search"
              inputMode="search"
              enterKeyHint="search"
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="off"
              spellCheck={false}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search categories"
              className="w-full min-h-11 pl-9 pr-10 rounded-lg bg-(--bg-3) border border-(--line) text-sm outline-none focus:border-(--brand)/50 [&::-webkit-search-cancel-button]:hidden"
            />
            {searching ? (
              <button
                type="button"
                onClick={() => setSearch("")}
                aria-label="Clear search"
                className="absolute right-1 top-1/2 -translate-y-1/2 size-9 flex items-center justify-center rounded-lg text-(--text-dim) hover:text-(--text)"
              >
                <X className="size-4" aria-hidden />
              </button>
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => bulk("select")}
              disabled={visibleList.length === 0}
              className={ACTION_BUTTON}
            >
              {searching ? "Select all shown" : "Select all"}
            </button>
            <button
              type="button"
              onClick={() => bulk("clear")}
              disabled={visibleList.length === 0}
              className={ACTION_BUTTON}
            >
              {searching ? "Clear all shown" : "Clear all"}
            </button>
            <span
              className="text-xs text-(--text-dim) basis-full sm:basis-auto"
              aria-live="polite"
            >
              {searching
                ? `${visibleList.length} of ${rawList.length} categories match`
                : `${rawList.length} categories`}
              {" · "}
              {`${selectedInList} selected`}
            </span>
          </div>
        </div>
      ) : null}

      {loading ? (
        <div className="flex items-center gap-2 text-sm text-(--text-muted)">
          <Loader2 className="size-4 animate-spin" aria-hidden />
          Loading categories…
        </div>
      ) : rawList.length === 0 ? (
        <p className="text-sm text-(--text-muted)">No categories loaded yet.</p>
      ) : visibleList.length === 0 ? (
        <p className="text-sm text-(--text-muted)">
          No categories match “{search.trim()}”.
        </p>
      ) : (
        <ul className="max-h-[min(50vh,360px)] overflow-y-auto overscroll-contain rounded-xl border border-(--line) divide-y divide-(--line) bg-(--bg-3)/40">
          {visibleList.map((c) => {
            const id = String(c.category_id);
            const checked = selection.has(id);
            return (
              <li key={id}>
                <button
                  type="button"
                  onClick={() => toggleId(id)}
                  className="w-full flex items-center gap-3 px-3 py-2.5 min-h-[2.75rem] text-left hover:bg-(--bg-2)/60"
                  aria-pressed={checked}
                >
                  <span
                    className={
                      checked
                        ? "size-5 rounded-md border border-(--brand)/50 bg-(--brand)/25 text-(--brand) flex items-center justify-center shrink-0"
                        : "size-5 rounded-md border border-(--line-2) bg-(--bg) shrink-0"
                    }
                    aria-hidden
                  >
                    {checked ? <Check className="size-3.5" /> : null}
                  </span>
                  <span className="flex-1 min-w-0 text-sm truncate text-(--text)">
                    {formatCategoryLabel(c.category_name)}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

