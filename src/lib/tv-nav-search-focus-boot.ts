import {
  clearTvSearchSessionActive,
  markTvSearchNavForFocus,
  wasTvSearchSessionActive,
} from "@/lib/tv-nav-search-focus";

let popstateWired = false;
let lastPath =
  typeof window !== "undefined" ? window.location.pathname : "";

export function bootTvSearchNavPopstateFocus() {
  if (popstateWired || typeof window === "undefined") return;
  popstateWired = true;
  lastPath = window.location.pathname;
  window.addEventListener("popstate", () => {
    const fromSearch = lastPath.startsWith("/app/search");
    queueMicrotask(() => {
      const path = window.location.pathname;
      if (fromSearch && !path.startsWith("/app/search")) {
        if (wasTvSearchSessionActive()) clearTvSearchSessionActive();
        markTvSearchNavForFocus();
      }
      lastPath = path;
    });
  });
}

export function syncTvSearchNavPath(pathname: string) {
  if (typeof window === "undefined") return;
  if (!popstateWired) bootTvSearchNavPopstateFocus();
  const prev = lastPath;
  lastPath = pathname;
  if (prev.startsWith("/app/search") && !pathname.startsWith("/app/search")) {
    if (wasTvSearchSessionActive()) clearTvSearchSessionActive();
    markTvSearchNavForFocus();
  }
}