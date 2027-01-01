"use client";

import { MY_LIST_LABEL } from "@/lib/my-list";
import {
  markTvSearchNavForFocus,
  markTvSearchSessionActive,
  clearTvSearchSessionActive,
  rememberTvSearchFromPath,
  isTvSearchNavFocusPending,
  readTvSearchFromPath,
  tryFocusTvSearchNav,
} from "@/lib/tv-nav-search-focus";
import {
  bootTvSearchNavPopstateFocus,
  syncTvSearchNavPath,
} from "@/lib/tv-nav-search-focus-boot";
import { tvRouteLabel } from "@/lib/tv-route-label";
import { cn } from "@/lib/utils";
import { ArrowLeft, Heart, Search, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";

type TvSubNavProps = {
  title?: string;
  backHref?: string;
  className?: string;
};

/** Lightweight top bar for TV sub-pages — Home, My List, and Settings. */
export function TvSubNav({
  title,
  backHref = "/app",
  className,
}: TvSubNavProps) {
  const pathname = usePathname();
  const router = useRouter();
  const label = title ?? tvRouteLabel(pathname);
  const onSearchPage = pathname.startsWith("/app/search");
  const searchBackHref =
    (onSearchPage ? readTvSearchFromPath() : null) ?? backHref;

  const warmHome = useCallback(() => {
    router.prefetch(backHref);
  }, [router, backHref]);

  const warmSearchReturn = useCallback(() => {
    router.prefetch(searchBackHref);
  }, [router, searchBackHref]);

  const focusSearchNavIfReturning = useCallback(
    (el: HTMLAnchorElement | null) => {
      if (!el || pathname.startsWith("/app/search")) return;
      if (!isTvSearchNavFocusPending()) return;
      tryFocusTvSearchNav();
    },
    [pathname]
  );

  const wirePopstateFocus = useCallback((el: HTMLElement | null) => {
    if (el) bootTvSearchNavPopstateFocus();
  }, []);

  syncTvSearchNavPath(pathname);

  return (
    <nav
      ref={wirePopstateFocus}
      data-tv-chrome-bar
      className={cn("tv-sub-nav", className)}
      aria-label="Page navigation"
    >
      <Link
        href={searchBackHref}
        prefetch
        data-tv-card-root
        onFocus={onSearchPage ? warmSearchReturn : warmHome}
        onPointerEnter={onSearchPage ? warmSearchReturn : warmHome}
        onClick={() => {
          if (!onSearchPage) return;
          clearTvSearchSessionActive();
          markTvSearchNavForFocus();
        }}
        className="tv-sub-nav__back focus-ring"
      >
        <ArrowLeft className="size-6 shrink-0" aria-hidden />
        <span>Home</span>
      </Link>
      <h1 className="tv-sub-nav__title">{label}</h1>
      <div className="tv-sub-nav__actions">
        <Link
          href="/app/favorites"
          data-tv-card-root
          className="tv-sub-nav__settings focus-ring"
          aria-label={MY_LIST_LABEL}
          aria-current={pathname.startsWith("/app/favorites") ? "page" : undefined}
        >
          <Heart className="size-6 shrink-0" aria-hidden />
          <span>{MY_LIST_LABEL}</span>
        </Link>
        <Link
          href="/app/search"
          prefetch
          data-tv-card-root
          data-tv-nav-search=""
          ref={focusSearchNavIfReturning}
          onClick={() => {
            rememberTvSearchFromPath(pathname);
            markTvSearchSessionActive();
          }}
          onPointerEnter={() => router.prefetch("/app/search")}
          className="tv-sub-nav__settings focus-ring"
          aria-label="Search"
          aria-current={onSearchPage ? "page" : undefined}
        >
          <Search className="size-6 shrink-0" aria-hidden />
          <span>Search</span>
        </Link>
        <Link
          href="/app/settings"
          data-tv-card-root
          className="tv-sub-nav__settings focus-ring"
          aria-label="Settings"
        >
          <Settings className="size-6" aria-hidden />
        </Link>
      </div>
    </nav>
  );
}
