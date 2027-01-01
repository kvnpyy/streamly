"use client";

import {
  isTvSearchNavFocusPending,
  markTvSearchSessionActive,
  rememberTvSearchFromPath,
  tryFocusTvSearchNav,
} from "@/lib/tv-nav-search-focus";
import {
  bootTvSearchNavPopstateFocus,
  syncTvSearchNavPath,
} from "@/lib/tv-nav-search-focus-boot";
import { TV_HOME_QUICK_NAV } from "@/lib/tv-home-nav";
import { Search } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback } from "react";
import { TvHomeQuickNav } from "@/components/tv/TvHomeQuickNav";
import { handleTvFreeGridKeyDown } from "@/lib/tv-living-room-spatial";

export function SourcesTvHomeChrome() {
  const pathname = usePathname();
  const router = useRouter();

  const wirePopstateFocus = useCallback((el: HTMLElement | null) => {
    if (el) bootTvSearchNavPopstateFocus();
  }, []);

  syncTvSearchNavPath(pathname);

  const restoreSearchRef = useCallback(
    (el: HTMLAnchorElement | null) => {
      if (!el || pathname.startsWith("/app/search")) return;
      if (!isTvSearchNavFocusPending()) return;
      tryFocusTvSearchNav();
    },
    [pathname]
  );

  return (
    <header
      ref={wirePopstateFocus}
      className="tv-sources-home-chrome"
      data-tv-chrome-bar
      aria-label="TV home"
    >
      <TvHomeQuickNav
        className="tv-sources-home-chrome__quick"
        items={TV_HOME_QUICK_NAV.filter((item) => item.href !== "/app/search")}
        onGridKeyDown={(target, event) =>
          handleTvFreeGridKeyDown(target, event.nativeEvent)
        }
      />
      <Link
        href="/app/search"
        prefetch
        ref={restoreSearchRef}
        data-tv-card-root
        data-tv-nav-search=""
        onClick={() => {
          rememberTvSearchFromPath(pathname);
          markTvSearchSessionActive();
        }}
        onPointerEnter={() => router.prefetch("/app/search")}
        className="tv-sources-home-chrome__search focus-ring"
        aria-label="Search"
      >
        <Search className="size-6 shrink-0" aria-hidden />
        <span>Search</span>
      </Link>
    </header>
  );
}