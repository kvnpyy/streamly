"use client";

import {
  CATEGORY_VISIBILITY_KINDS,
  planCategoryVisibilityPull,
  sanitizeSyncedCategoryVisibility,
  visibilityIdsEqual,
  type LocalCategoryVisibility,
  type SyncedCategoryVisibility,
} from "@/lib/category-visibility-sync";
import {
  categoryVisibilityPrefKey,
  getVisibleCategoryIds,
  type CategoryVisibilityKind,
} from "@/lib/category-visibility";
import {
  onPrefsFinishHydration,
  prefsHasHydrated,
} from "@/lib/prefs-persist-api";
import { useAuth } from "@/store/auth";
import { browseAccountKey, usePrefs } from "@/store/preferences";
import { useSession } from "next-auth/react";
import { useEffect, useRef, useSyncExternalStore } from "react";

const PUSH_DEBOUNCE_MS = 1200;

function subscribePrefsHydrated(onStoreChange: () => void): () => void {
  if (prefsHasHydrated()) return () => {};
  return onPrefsFinishHydration(onStoreChange);
}

function readLocal(accountKey: string): LocalCategoryVisibility {
  const prefs = usePrefs.getState().browseByAccount[accountKey];
  return {
    live: getVisibleCategoryIds(prefs, "live"),
    movies: getVisibleCategoryIds(prefs, "movies"),
    series: getVisibleCategoryIds(prefs, "series"),
  };
}

async function fetchRemote(
  accountKey: string
): Promise<SyncedCategoryVisibility | null> {
  try {
    const url = new URL(`${window.location.origin}/api/browse-prefs`);
    url.searchParams.set("accountKey", accountKey);
    const res = await fetch(url.toString(), {
      credentials: "include",
      cache: "no-store",
    });
    if (!res.ok) return null;
    const data = (await res.json().catch(() => ({}))) as {
      categoryVisibility?: unknown;
    };
    return sanitizeSyncedCategoryVisibility(data.categoryVisibility);
  } catch {
    return null;
  }
}

/** Returns "ok", "stale" (409: user row gone, stop syncing) or "failed". */
async function pushRemote(
  accountKey: string,
  categoryVisibility: SyncedCategoryVisibility,
  keepalive: boolean
): Promise<"ok" | "stale" | "failed"> {
  try {
    const res = await fetch(`${window.location.origin}/api/browse-prefs`, {
      method: "PUT",
      credentials: "include",
      keepalive,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ accountKey, categoryVisibility }),
    });
    if (res.status === 409) return "stale";
    return res.ok ? "ok" : "failed";
  } catch {
    return "failed";
  }
}

/**
 * Keeps Settings → Category visibility in step across devices for a signed-in
 * Stream user. The server copy wins on load; a pick this device made that the
 * server has never seen is sent up first. Guests (no Stream session) stay local.
 */
export function CategoryVisibilitySyncBootstrap() {
  const creds = useAuth((s) => s.creds);
  const { status } = useSession();
  const signedIn = status === "authenticated";
  const accountKey = creds ? browseAccountKey(creds) : null;
  const prefsHydrated = useSyncExternalStore(
    subscribePrefsHydrated,
    () => prefsHasHydrated(),
    () => false
  );

  const blockedRef = useRef(false);
  useEffect(() => {
    if (!signedIn) blockedRef.current = false;
  }, [signedIn]);

  useEffect(() => {
    if (!signedIn || !accountKey || !prefsHydrated) return;
    const key = accountKey;
    let disposed = false;
    /** What the server is known to hold per kind (undefined until the first pull). */
    const synced: Partial<Record<CategoryVisibilityKind, string[] | undefined>> =
      {};
    let pulled = false;
    let pulling = false;
    let pushing = false;
    let pushAgain = false;
    let timer: number | null = null;
    let lastPullAt = 0;

    const pendingKinds = () => {
      const out = new Set<CategoryVisibilityKind>();
      if (!pulled) return out;
      const local = readLocal(key);
      for (const kind of CATEGORY_VISIBILITY_KINDS) {
        if (!visibilityIdsEqual(local[kind], synced[kind])) out.add(kind);
      }
      return out;
    };

    const pushNow = (keepalive: boolean) => {
      if (disposed || blockedRef.current || !pulled) return;
      if (pushing) {
        pushAgain = true;
        return;
      }
      const pending = pendingKinds();
      if (pending.size === 0) return;
      const local = readLocal(key);
      const body: SyncedCategoryVisibility = {};
      for (const kind of pending) {
        const ids = local[kind];
        body[kind] = ids && ids.length > 0 ? ids : null;
      }
      pushing = true;
      void pushRemote(key, body, keepalive).then((result) => {
        pushing = false;
        if (result === "stale") blockedRef.current = true;
        if (result === "ok") {
          for (const kind of pending) synced[kind] = local[kind];
        }
        if (
          pushAgain ||
          (result === "ok" && !disposed && pendingKinds().size > 0)
        ) {
          pushAgain = false;
          if (!disposed && !blockedRef.current) schedulePush();
        }
      });
    };

    const schedulePush = () => {
      if (timer !== null) window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        timer = null;
        pushNow(false);
      }, PUSH_DEBOUNCE_MS);
    };

    const pull = async () => {
      if (disposed || blockedRef.current || pulling) return;
      if (Date.now() - lastPullAt < 1_500) return;
      pulling = true;
      lastPullAt = Date.now();
      try {
        const remote = await fetchRemote(key);
        if (disposed || remote === null) {
          lastPullAt = 0;
          return;
        }
        // Edits made while the request was in flight count as unsent, even on the first pull.
        const local = readLocal(key);
        const pending = pulled ? pendingKinds() : new Set<CategoryVisibilityKind>();
        const plan = planCategoryVisibilityPull(local, remote, pending);
        for (const kind of CATEGORY_VISIBILITY_KINDS) {
          const r = remote[kind];
          if (r !== undefined) synced[kind] = r && r.length > 0 ? r : undefined;
          else synced[kind] = undefined;
        }
        pulled = true;
        const applyKinds = Object.keys(plan.apply) as CategoryVisibilityKind[];
        if (applyKinds.length > 0) {
          const patch: Record<string, string[] | undefined> = {};
          for (const kind of applyKinds) {
            patch[categoryVisibilityPrefKey(kind)] = plan.apply[kind];
          }
          usePrefs.getState().setBrowsePref(key, patch);
        }
        if (Object.keys(plan.push).length > 0) pushNow(false);
      } finally {
        pulling = false;
      }
    };

    // A local edit marks that kind unsent; push it after a short pause.
    const unsub = usePrefs.subscribe((state, prev) => {
      if (state.browseByAccount[key] === prev.browseByAccount[key]) return;
      if (!pulled) return;
      if (pendingKinds().size > 0) schedulePush();
    });

    const startTimer = window.setTimeout(() => void pull(), 400);

    const onVisible = () => {
      if (document.visibilityState === "hidden") {
        if (timer !== null) {
          window.clearTimeout(timer);
          timer = null;
        }
        pushNow(true);
        return;
      }
      void pull();
    };
    const onFocus = () => {
      if (document.visibilityState === "visible") void pull();
    };
    const onPageHide = () => pushNow(true);

    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onFocus);
    window.addEventListener("pagehide", onPageHide);

    return () => {
      disposed = true;
      unsub();
      window.clearTimeout(startTimer);
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("pagehide", onPageHide);
      const hadTimer = timer !== null;
      if (timer !== null) window.clearTimeout(timer);
      if (hadTimer || pendingKinds().size > 0) {
        // Flush an unsent pick (sign-out, playlist switch) before dropping state.
        disposed = false;
        pushNow(true);
        disposed = true;
      }
    };
  }, [signedIn, accountKey, prefsHydrated]);

  return null;
}
