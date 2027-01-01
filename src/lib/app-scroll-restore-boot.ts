import { usePlayer } from "@/store/player";

const STORAGE_KEY = "streamly:scroll-map:v2";
const SCROLL_STATE_ID = "streamlyScrollId";

type BootState = {
  activeId: string | null;
  lastScrollY: number;
  restoreLockUntil: number;
  backNavigation: boolean;
  navLeaving: boolean;
  prevPath: string | null;
  leavingId: string | null;
  pinnedScrollY: number | null;
};

const state: BootState = {
  activeId: null,
  lastScrollY: 0,
  restoreLockUntil: 0,
  backNavigation: false,
  navLeaving: false,
  prevPath: null,
  leavingId: null,
  pinnedScrollY: null,
};

let installed = false;
let scrollTimer: ReturnType<typeof setTimeout> | null = null;
let historyPatched = false;
let pendingRestoreY: number | null = null;
let restoreResizeObserver: ResizeObserver | null = null;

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
    /* ignore */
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

function pathnameScrollKey(pathname: string): string {
  return `path:${pathname}`;
}

function savedScrollForId(id: string, pathname?: string): number | undefined {
  const map = readMap();
  const y = map[id];
  if (typeof y === "number" && y > 0) return y;
  const pathKey = pathname ? pathnameScrollKey(pathname) : undefined;
  if (pathKey) {
    const byPath = map[pathKey];
    if (typeof byPath === "number" && byPath > 0) return byPath;
  }
  return undefined;
}

function persistScroll(id: string, y: number, pathname?: string) {
  if (!onAppPath()) return;
  const path = pathname ?? window.location.pathname;
  const pathKey = path.startsWith("/app") ? pathnameScrollKey(path) : null;
  if (
    state.navLeaving &&
    state.pinnedScrollY != null &&
    pathKey &&
    state.prevPath === path
  ) {
    return;
  }
  const map = readMap();
  map[id] = y;
  if (pathKey) {
    map[pathKey] = y;
  }
  writeMap(map);
}

function saveNow() {
  if (Date.now() < state.restoreLockUntil) return;
  if (state.navLeaving) return;
  const id = state.activeId ?? ensureScrollId();
  const y = state.lastScrollY;
  if (y <= 0 && savedScrollForId(id, window.location.pathname) != null) return;
  persistScroll(id, y, window.location.pathname);
}

function stopPendingRestoreWatch() {
  pendingRestoreY = null;
  restoreResizeObserver?.disconnect();
  restoreResizeObserver = null;
}

function restoreScrollForId(id: string, pathname?: string) {
  if (!onAppPath()) return;
  const path = pathname ?? window.location.pathname;
  const y = savedScrollForId(id, path);
  if (y == null) return;
  state.restoreLockUntil = Date.now() + 1800;
  state.lastScrollY = y;
  restoreResizeObserver?.disconnect();
  restoreResizeObserver = null;
  pendingRestoreY = y;

  const apply = () => {
    if (pendingRestoreY == null) return;
    window.scrollTo(0, pendingRestoreY);
    state.lastScrollY = pendingRestoreY;
  };

  let tries = 0;
  const tick = () => {
    apply();
    tries += 1;
    const needMore =
      tries < 40 &&
      document.documentElement.scrollHeight <
        pendingRestoreY! + window.innerHeight * 0.55;
    if (needMore) {
      setTimeout(tick, 100);
    } else if (
      pendingRestoreY != null &&
      Math.abs(window.scrollY - pendingRestoreY) > 48
    ) {
      setTimeout(tick, 150);
    }
  };
  tick();

  if (typeof ResizeObserver !== "undefined") {
    restoreResizeObserver = new ResizeObserver(() => {
      if (pendingRestoreY == null || Date.now() > state.restoreLockUntil) {
        stopPendingRestoreWatch();
        return;
      }
      if (document.documentElement.scrollHeight >= pendingRestoreY + window.innerHeight * 0.4) {
        apply();
      }
    });
    restoreResizeObserver.observe(document.documentElement);
    restoreResizeObserver.observe(document.body);
  }
}

function pinScrollBeforeLeave(target: Element | null) {
  const anchor = target?.closest?.('a[href^="/"]');
  if (
    !anchor ||
    anchor.hasAttribute("download") ||
    anchor.getAttribute("target")
  ) {
    return;
  }
  if (state.navLeaving && state.pinnedScrollY != null) return;
  const id = state.activeId ?? ensureScrollId();
  const y = window.scrollY > 0 ? window.scrollY : state.lastScrollY;
  state.lastScrollY = y;
  state.pinnedScrollY = y;
  state.navLeaving = true;
  state.leavingId = id;
  state.restoreLockUntil = Date.now() + 1200;
  persistScroll(id, y, window.location.pathname);
}

function persistLeavingIdIfNeeded() {
  const id = state.leavingId;
  if (!id || !state.navLeaving) return;
  const y = state.pinnedScrollY ?? state.lastScrollY;
  const leavePath = state.prevPath ?? window.location.pathname;
  if (y <= 0 && savedScrollForId(id, leavePath) != null) return;
  persistScroll(id, y, leavePath);
}

function onRouteChange(pathnameOverride?: string) {
  const pathname = pathnameOverride ?? window.location.pathname;
  if (!pathname.startsWith("/app")) return;

  if (
    state.prevPath &&
    state.prevPath !== pathname &&
    !state.backNavigation &&
    !state.navLeaving &&
    state.activeId
  ) {
    const y = Math.max(state.lastScrollY, window.scrollY);
    if (y > 0) persistScroll(state.activeId, y, state.prevPath);
  }

  const id = ensureScrollId();
  state.activeId = id;
  if (!state.backNavigation) {
    state.lastScrollY = window.scrollY;
  }

  if (state.backNavigation) {
    state.backNavigation = false;
    restoreScrollForId(id, pathname);
  } else if (state.prevPath !== null && state.prevPath !== pathname) {
    if (savedScrollForId(id, pathname) != null) {
      restoreScrollForId(id, pathname);
    } else {
      stopPendingRestoreWatch();
      state.lastScrollY = 0;
      window.scrollTo(0, 0);
    }
  } else {
    const navEntry = performance.getEntriesByType("navigation")[0] as
      | PerformanceNavigationTiming
      | undefined;
    if (navEntry?.type === "back_forward") {
      restoreScrollForId(id, pathname);
    }
  }

  state.navLeaving = false;
  state.leavingId = null;
  state.pinnedScrollY = null;
  state.prevPath = pathname;
}

function scheduleRestoreBursts(id: string, pathname: string) {
  const attempt = () => restoreScrollForId(id, pathname);
  attempt();
  requestAnimationFrame(attempt);
  window.setTimeout(attempt, 0);
  window.setTimeout(attempt, 80);
  window.setTimeout(attempt, 220);
  window.setTimeout(attempt, 480);
}

/** Called from `AppScrollRestore` render when `usePathname()` changes (no effect hooks). */
export function notifyAppPathname(pathname: string): void {
  if (!pathname.startsWith("/app")) return;
  bootAppScrollRestore();
  if (state.prevPath === pathname && !state.backNavigation) {
    const id = state.activeId ?? ensureScrollId();
    const y = savedScrollForId(id, pathname);
    if (y != null && Math.abs(window.scrollY - y) > 48) {
      scheduleRestoreBursts(id, pathname);
    }
    return;
  }
  onRouteChange(pathname);
}

const LEAVE_SCROLL_GUARD_PX = 180;

function pinLeaveScrollFromMapIfNeeded() {
  if (!onAppPath() || state.pinnedScrollY != null) return;
  const leavePath = window.location.pathname;
  const id = state.activeId ?? ensureScrollId();
  const existing = savedScrollForId(id, leavePath);
  const scrollY = window.scrollY;
  let y = scrollY;
  if (existing != null && Math.abs(scrollY - existing) > LEAVE_SCROLL_GUARD_PX) {
    y = existing;
  }
  if (y <= 0) return;
  state.pinnedScrollY = y;
  state.navLeaving = true;
  state.leavingId = id;
  state.lastScrollY = y;
  persistScroll(id, y, leavePath);
}

function patchHistory() {
  if (historyPatched || typeof window === "undefined") return;
  historyPatched = true;

  const origPush = history.pushState.bind(history);
  const origReplace = history.replaceState.bind(history);

  history.pushState = (...args: Parameters<typeof history.pushState>) => {
    pinLeaveScrollFromMapIfNeeded();
    persistLeavingIdIfNeeded();
    const result = origPush(...args);
    queueMicrotask(() => onRouteChange());
    return result;
  };
  history.replaceState = (...args: Parameters<typeof history.replaceState>) => {
    const result = origReplace(...args);
    queueMicrotask(() => onRouteChange());
    return result;
  };
}

function installListeners() {
  if ("scrollRestoration" in history) {
    history.scrollRestoration = "manual";
  }
  patchHistory();

  window.addEventListener(
    "scroll",
    () => {
      if (!onAppPath()) return;
      state.lastScrollY = window.scrollY;
      if (scrollTimer) return;
      scrollTimer = setTimeout(() => {
        scrollTimer = null;
        saveNow();
      }, 120);
    },
    { passive: true }
  );

  window.addEventListener("pagehide", () => saveNow());

  window.addEventListener("popstate", () => {
    if (!onAppPath()) return;
    state.backNavigation = true;
    state.activeId = ensureScrollId();
    const path = window.location.pathname;
    scheduleRestoreBursts(state.activeId, path);
    queueMicrotask(() => onRouteChange(path));
  });

  window.addEventListener("pageshow", (e: Event) => {
    if (!onAppPath()) return;
    const ev = e as PageTransitionEvent;
    if (ev.persisted) {
      state.activeId = ensureScrollId();
      restoreScrollForId(state.activeId, window.location.pathname);
    }
  });

  document.addEventListener(
    "pointerdown",
    (e) => {
      if (!onAppPath()) return;
      pinScrollBeforeLeave(e.target as Element | null);
    },
    true
  );

  usePlayer.subscribe((s, prev) => {
    if (!onAppPath()) return;
    if (s.open && !prev.open) {
      const id = state.activeId ?? ensureScrollId();
      const y = Math.max(state.lastScrollY, window.scrollY);
      state.lastScrollY = y;
      persistScroll(id, y, window.location.pathname);
    }
    if (!s.open && prev.open) {
      window.setTimeout(() => {
        const id = state.activeId ?? ensureScrollId();
        restoreScrollForId(id, window.location.pathname);
      }, 420);
    }
  });

}

/** One-time document scroll restore for /app routes (no React effect hooks). */
export function bootAppScrollRestore(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  installListeners();
  state.activeId = ensureScrollId();
  state.prevPath = window.location.pathname;
  const navEntry = performance.getEntriesByType("navigation")[0] as
    | PerformanceNavigationTiming
    | undefined;
  if (navEntry?.type === "back_forward") {
    restoreScrollForId(state.activeId, window.location.pathname);
  }
}