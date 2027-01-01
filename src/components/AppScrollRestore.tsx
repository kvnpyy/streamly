"use client";

import { usePathname } from "next/navigation";
import { useLayoutEffect, useRef } from "react";

const STORAGE_KEY = "streamly:scroll-map:v2";
const SCROLL_STATE_ID = "streamlyScrollId";

function readMap(): Record<string, number> {
  try {
    return JSON.parse(sessionStorage.getItem(STORAGE_KEY) || "{}") as Record<
      string,
      number
    >;
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, number>) {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(map));
  } catch {
    /* ignore quota */
  }
}

function newScrollId(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 9)}`;
}

function onAppPath(): boolean {
  return typeof window !== "undefined" && window.location.pathname.startsWith("/app");
}

function ensureScrollId(): string {
  const st = history.state as Record<string, unknown> | null;
  const existing = st?.[SCROLL_STATE_ID];
  if (typeof existing === "string" && existing.length > 0) return existing;
  const id = newScrollId();
  history.replaceState({ ...(st ?? {}), [SCROLL_STATE_ID]: id }, "");
  return id;
}

function savedScrollForId(id: string): number | undefined {
  const y = readMap()[id];
  return typeof y === "number" && y > 0 ? y : undefined;
}

/** Per history-entry scroll restore for /app (document scrolling). */
export function AppScrollRestore() {
  const pathname = usePathname();
  const activeIdRef = useRef<string | null>(null);
  const lastScrollYRef = useRef(0);
  const restoreLockUntilRef = useRef(0);
  const backNavigationRef = useRef(false);
  const navLeavingRef = useRef(false);
  const prevPathRef = useRef<string | null>(null);

  const persistScroll = (id: string, y: number) => {
    if (!onAppPath()) return;
    const map = readMap();
    map[id] = y;
    writeMap(map);
  };

  const saveNow = () => {
    if (Date.now() < restoreLockUntilRef.current) return;
    if (navLeavingRef.current) return;
    const id = activeIdRef.current ?? ensureScrollId();
    const y = lastScrollYRef.current;
    if (y <= 0 && savedScrollForId(id) != null) return;
    persistScroll(id, y);
  };

  const restoreScrollForId = (id: string) => {
    if (!onAppPath()) return;
    const y = savedScrollForId(id);
    if (y == null) return;
    restoreLockUntilRef.current = Date.now() + 900;
    lastScrollYRef.current = y;
    let tries = 0;
    const tick = () => {
      window.scrollTo(0, y);
      tries += 1;
      if (
        tries < 24 &&
        document.documentElement.scrollHeight < y + window.innerHeight * 0.6
      ) {
        setTimeout(tick, 100);
      }
    };
    tick();
  };

  useLayoutEffect(() => {
    if (!pathname.startsWith("/app")) return;

    if ("scrollRestoration" in history) {
      history.scrollRestoration = "manual";
    }

    let scrollTimer: ReturnType<typeof setTimeout> | null = null;
    const onScroll = () => {
      if (!onAppPath()) return;
      lastScrollYRef.current = window.scrollY;
      if (scrollTimer) return;
      scrollTimer = setTimeout(() => {
        scrollTimer = null;
        saveNow();
      }, 120);
    };

    const onPopState = () => {
      if (!onAppPath()) return;
      backNavigationRef.current = true;
      activeIdRef.current = ensureScrollId();
      restoreScrollForId(activeIdRef.current);
    };

    const onPageShow = (e: PageTransitionEvent) => {
      if (!onAppPath()) return;
      if (e.persisted) {
        activeIdRef.current = ensureScrollId();
        restoreScrollForId(activeIdRef.current);
      }
    };

    const pinScrollBeforeLeave = (target: Element | null) => {
      const anchor = target?.closest?.('a[href^="/"]');
      if (
        !anchor ||
        anchor.hasAttribute("download") ||
        anchor.getAttribute("target")
      ) {
        return;
      }
      const id = activeIdRef.current ?? ensureScrollId();
      const y = Math.max(lastScrollYRef.current, window.scrollY);
      lastScrollYRef.current = y;
      navLeavingRef.current = true;
      restoreLockUntilRef.current = Date.now() + 1200;
      persistScroll(id, y);
    };

    const onPointerDown = (e: PointerEvent) => {
      if (!onAppPath()) return;
      pinScrollBeforeLeave(e.target as Element | null);
    };

    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("pagehide", saveNow);
    window.addEventListener("popstate", onPopState);
    window.addEventListener("pageshow", onPageShow);
    document.addEventListener("pointerdown", onPointerDown, true);

    return () => {
      if (!navLeavingRef.current) saveNow();
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("pagehide", saveNow);
      window.removeEventListener("popstate", onPopState);
      window.removeEventListener("pageshow", onPageShow);
      document.removeEventListener("pointerdown", onPointerDown, true);
      if (scrollTimer) clearTimeout(scrollTimer);
    };
  }, [pathname]);

  useLayoutEffect(() => {
    if (!pathname.startsWith("/app")) return;

    navLeavingRef.current = false;
    const id = ensureScrollId();
    activeIdRef.current = id;
    lastScrollYRef.current = window.scrollY;

    return () => {
      if (navLeavingRef.current) return;
      if (Date.now() < restoreLockUntilRef.current) return;
      const y = lastScrollYRef.current;
      if (y <= 0 && savedScrollForId(id) != null) return;
      persistScroll(id, y);
    };
  }, [pathname]);

  useLayoutEffect(() => {
    if (!pathname.startsWith("/app")) return;

    const id = activeIdRef.current ?? ensureScrollId();

    if (backNavigationRef.current) {
      backNavigationRef.current = false;
      restoreScrollForId(id);
    } else if (
      prevPathRef.current !== null &&
      prevPathRef.current !== pathname
    ) {
      if (savedScrollForId(id) != null) {
        restoreScrollForId(id);
      } else {
        lastScrollYRef.current = 0;
        window.scrollTo(0, 0);
      }
    } else {
      const navEntry = performance.getEntriesByType("navigation")[0] as
        | PerformanceNavigationTiming
        | undefined;
      if (navEntry?.type === "back_forward") {
        restoreScrollForId(id);
      }
    }

    prevPathRef.current = pathname;
  }, [pathname]);

  return null;
}