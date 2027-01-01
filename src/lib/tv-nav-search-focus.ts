/** sessionStorage: focus the TV nav search control after leaving `/app/search`. */
export const TV_NAV_SEARCH_FOCUS_KEY = "streamly-tv-focus-search-nav";

/** sessionStorage: pathname to return to from search via Back (not always home). */
export const TV_SEARCH_FROM_PATH_KEY = "streamly-tv-search-from";

export const TV_NAV_SEARCH_SELECTOR = "[data-tv-nav-search]";

export const TV_SEARCH_SESSION_ACTIVE_KEY = "streamly-tv-search-session-active";

export function markTvSearchSessionActive(): void {
  try {
    sessionStorage.setItem(TV_SEARCH_SESSION_ACTIVE_KEY, "1");
  } catch {
    /* noop */
  }
}

export function clearTvSearchSessionActive(): void {
  try {
    sessionStorage.removeItem(TV_SEARCH_SESSION_ACTIVE_KEY);
  } catch {
    /* noop */
  }
}

export function wasTvSearchSessionActive(): boolean {
  try {
    return sessionStorage.getItem(TV_SEARCH_SESSION_ACTIVE_KEY) === "1";
  } catch {
    return false;
  }
}

export function markTvSearchNavForFocus(): void {
  try {
    sessionStorage.setItem(TV_NAV_SEARCH_FOCUS_KEY, "1");
  } catch {
    /* private mode / disabled storage */
  }
}

export function consumeTvSearchNavFocus(): boolean {
  try {
    if (sessionStorage.getItem(TV_NAV_SEARCH_FOCUS_KEY) !== "1") return false;
    sessionStorage.removeItem(TV_NAV_SEARCH_FOCUS_KEY);
    return true;
  } catch {
    return false;
  }
}

export function rememberTvSearchFromPath(pathname: string): void {
  try {
    sessionStorage.setItem(TV_SEARCH_FROM_PATH_KEY, pathname);
  } catch {
    /* noop */
  }
}

export function readTvSearchFromPath(): string | null {
  try {
    return sessionStorage.getItem(TV_SEARCH_FROM_PATH_KEY);
  } catch {
    return null;
  }
}