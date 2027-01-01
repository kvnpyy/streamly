"use client";

import { PlaylistSwitcher } from "@/components/PlaylistSwitcher";
import { BrandMark } from "@/components/BrandMark";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { isAmazonSilkUserAgent } from "@/lib/tv-user-agent";
import { cn } from "@/lib/utils";
import { SITE_NAME } from "@/lib/site-brand";
import { useDebouncedValue } from "@/lib/use-debounce";
import {
  catalogBrowseSearchPlaceholder,
  useCatalogBrowseSearchOptional,
} from "@/lib/catalog-browse-search-context";
import { useLiveSearchContextOptional } from "@/lib/live-search-context";
import { LIVE_PAGE_PATH } from "@/lib/use-live-page-search";
import { Search, Sparkles } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  Suspense,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";

function subscribeNoop() {
  return () => {};
}

function getSilkClientSnapshot() {
  return (
    typeof navigator !== "undefined" &&
    isAmazonSilkUserAgent(navigator.userAgent)
  );
}

function getSilkServerSnapshot() {
  return false;
}

function TopBarSearchSkeleton() {
  return (
    <div className="sticky top-0 z-30 pt-[env(safe-area-inset-top,0px)]">
      <div className="glass border-b border-(--line) h-[3.25rem] sm:h-14 animate-pulse bg-(--bg-2)/40" />
    </div>
  );
}

function routeTitle(pathname: string): string | undefined {
  if (pathname === "/app") return "Home";
  if (pathname.startsWith("/app/live")) return "Live TV";
  if (pathname.startsWith("/app/movies")) return "Movies";
  if (pathname.startsWith("/app/series")) return "Series";
  if (pathname.startsWith("/app/favorites")) return "My List";
  if (pathname.startsWith("/app/search")) return "Search";
  if (pathname.startsWith("/app/settings")) return "Settings";
  if (pathname.startsWith("/app/admin")) return "Admin";
  if (pathname.startsWith("/app/continue")) return "Continue";
  return undefined;
}

function TopBarInner({
  title,
  subtitle,
  pinned = false,
}: {
  title?: string;
  subtitle?: string;
  pinned?: boolean;
}) {
  const tv = useTvBrowser();
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();
  /** Draft text when not on `/app/search` (URL owns the field on the search page). */
  const [offRouteQuery, setOffRouteQuery] = useState("");
  const silkUa = useSyncExternalStore(
    subscribeNoop,
    getSilkClientSnapshot,
    getSilkServerSnapshot
  );
  const ref = useRef<HTMLInputElement>(null);

  const showSearchSubmit = tv || silkUa;
  const onSearchPage = pathname === "/app/search";
  const liveSearch = useLiveSearchContextOptional();
  const catalogSearch = useCatalogBrowseSearchOptional();
  const onLivePage = pathname === LIVE_PAGE_PATH && liveSearch != null;
  const onCatalogBrowse = catalogSearch != null;
  const urlQ = sp.get("q") ?? "";

  /**
   * Local draft state for the search input when on /app/search.
   * - null  → user hasn't typed yet; input falls back to urlQ from the URL.
   * - string → user typed; shown instantly, URL updated after 300 ms debounce.
   *
   * No effects needed to initialise/reset: `searchDraft ?? urlQ` naturally
   * shows the URL value until the user starts typing, and the non-search-page
   * branch uses offRouteQuery so the draft is invisible when not on /app/search.
   */
  const [searchDraft, setSearchDraft] = useState<string | null>(null);
  const debouncedDraft = useDebouncedValue(searchDraft ?? "", 300);

  // Push debounced draft to the URL (only when the user has typed something).
  // Guard `trimmed === urlQ.trim()` breaks the potential re-run loop after
  // router.replace updates sp, which re-runs this effect with the new urlQ.
  useEffect(() => {
    if (searchDraft === null || !onSearchPage) return;
    const trimmed = debouncedDraft.trim();
    if (trimmed === urlQ.trim()) return;
    const params = new URLSearchParams(sp.toString());
    if (trimmed) params.set("q", trimmed);
    else params.delete("q");
    const qs = params.toString();
    router.replace(qs ? `/app/search?${qs}` : "/app/search", { scroll: false });
  }, [debouncedDraft, searchDraft, onSearchPage, urlQ, sp, router]);

  // Ctrl/Cmd+K focuses the search input.
  const inputValue = onSearchPage
    ? (searchDraft ?? urlQ)
    : onLivePage && liveSearch
      ? liveSearch.inputValue
      : onCatalogBrowse && catalogSearch
        ? catalogSearch.inputValue
        : offRouteQuery;

  const pageTitle = title ?? routeTitle(pathname);
  const onHome = pathname === "/app";

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        ref.current?.focus();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      className={cn(
        "z-30 shrink-0 pt-[env(safe-area-inset-top,0px)]",
        pinned ? "relative" : "sticky top-0"
      )}
    >
      <div
        data-app-topbar
        className={cn(
          "bg-(--bg-0) border-b border-(--line) shadow-sm flex items-center gap-2 sm:gap-4",
          tv ? "px-4 py-2" : "px-3 sm:px-6 py-2.5 sm:py-3"
        )}
      >
        <Link
          href="/app"
          className={cn(
            "lg:hidden shrink-0 inline-flex items-center gap-2 rounded-xl p-1 -ml-1 touch-manipulation transition-colors",
            onHome
              ? "ring-2 ring-(--brand)/35 bg-(--brand)/10"
              : "hover:bg-(--bg-2) active:bg-(--bg-3)"
          )}
          aria-label={`${SITE_NAME} home`}
          aria-current={onHome ? "page" : undefined}
        >
          <BrandMark size={8} />
        </Link>

        {(pageTitle || subtitle) && (
          <div
            className={cn(
              "min-w-0 shrink-0 max-w-[7rem] sm:max-w-none",
              onHome && "lg:block hidden"
            )}
          >
            {pageTitle && (
              <div
                className={cn(
                  "font-semibold tracking-tight truncate",
                  subtitle ? "text-sm sm:text-base" : "text-sm sm:text-base"
                )}
              >
                {pageTitle}
              </div>
            )}
            {subtitle && (
              <div className="hidden sm:block text-xs text-(--text-muted) truncate">
                {subtitle}
              </div>
            )}
          </div>
        )}

        <PlaylistSwitcher className="flex sm:hidden shrink-0" compact />
        <PlaylistSwitcher className="hidden sm:flex shrink-0 mr-1.5 xl:mr-2" />

        <form
          className="flex-1 max-w-2xl mx-auto flex items-stretch gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            const v = inputValue.trim();
            if (!v) return;
            if (onLivePage && liveSearch) {
              liveSearch.setInputValue(v);
              return;
            }
            if (onCatalogBrowse && catalogSearch) {
              catalogSearch.setInputValue(v);
              return;
            }
            router.push(`/app/search?q=${encodeURIComponent(v)}`);
          }}
        >
          <label className="flex flex-1 min-w-0 items-center gap-2 h-10 px-3 rounded-xl bg-(--bg-2) border border-(--line) shadow-[inset_0_1px_0_rgba(255,255,255,0.04)] transition-[border-color,box-shadow,background-color] duration-200 focus-within:border-(--brand)/45 focus-within:bg-(--bg-2)/90 focus-within:ring-2 focus-within:ring-(--brand)/22 focus-within:shadow-[inset_0_1px_0_rgba(255,255,255,0.06),0_0_0_1px_rgba(124,92,255,0.15)]">
            <Search className="size-4 text-(--text-muted) shrink-0" />
            <input
              ref={ref}
              id="global-search-input"
              value={inputValue}
              onInput={(e) => {
                const v = e.currentTarget.value;
                if (onSearchPage) {
                  setSearchDraft(v);
                } else if (onLivePage && liveSearch) {
                  liveSearch.setInputValue(v);
                } else if (onCatalogBrowse && catalogSearch) {
                  catalogSearch.setInputValue(v);
                } else {
                  setOffRouteQuery(v);
                }
              }}
              onChange={(e) => {
                const v = e.target.value;
                if (onSearchPage) {
                  setSearchDraft(v);
                } else if (onLivePage && liveSearch) {
                  liveSearch.setInputValue(v);
                } else if (onCatalogBrowse && catalogSearch) {
                  catalogSearch.setInputValue(v);
                } else {
                  setOffRouteQuery(v);
                }
              }}
              placeholder={
                onLivePage
                  ? "Search channels or programs…"
                  : onCatalogBrowse && catalogSearch
                    ? catalogBrowseSearchPlaceholder(catalogSearch.kind)
                    : "Search shows, events, movies…"
              }
              className="bg-transparent outline-none text-sm w-full min-w-0 placeholder:text-(--text-muted)"
            />
            {!tv && (
              <kbd className="hidden sm:inline shrink-0 text-[10px] text-(--text-muted) border border-(--line-2) rounded px-1.5 py-0.5">
                ⌘K
              </kbd>
            )}
          </label>
          {showSearchSubmit && (
            <button
              type="submit"
              className="shrink-0 h-10 px-3 sm:px-4 rounded-xl btn-brand text-sm font-medium min-w-[4.5rem]"
            >
              Search
            </button>
          )}
        </form>

        <div
          className={cn(
            "hidden lg:flex items-center gap-2 text-[11px] text-(--text-muted)",
            tv && "lg:hidden"
          )}
        >
          <Sparkles className="size-3.5 text-(--brand-2)" />
          <span className="hidden sm:inline">{SITE_NAME} — smooth playback</span>
        </div>
      </div>
    </div>
  );
}

export function TopBar({
  title,
  subtitle,
  pinned,
}: {
  title?: string;
  subtitle?: string;
  pinned?: boolean;
}) {
  return (
    <Suspense fallback={<TopBarSearchSkeleton />}>
      <TopBarInner title={title} subtitle={subtitle} pinned={pinned} />
    </Suspense>
  );
}
