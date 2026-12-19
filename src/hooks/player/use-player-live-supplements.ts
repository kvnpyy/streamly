"use client";

import { useEffect, type RefObject } from "react";
import type Hls from "hls.js";
import { isAppleMobileWebKitDevice } from "@/lib/browser";
import { tryCapAbrLower } from "@/lib/live-hls-playback";
import { isTvClassUserAgent } from "@/lib/tv-user-agent";
import type { PlayerSource } from "@/store/player";
import type { PlayerPlaylist } from "@/store/player";

export type UsePlayerLiveSupplementsParams = {
  open: boolean;
  current: PlayerSource | null;
  chromiumDesktopClient: boolean;
  silkLikeClient: boolean;
  mobileLikeViewport: boolean;
  tvBrowser: boolean;
  videoRef: RefObject<HTMLVideoElement | null>;
  hlsRef: RefObject<InstanceType<typeof Hls> | null>;
  playlist: PlayerPlaylist | null;
  index: number;
};

/** Live ABR downshift on repeated `waiting`, playlist warm. */
export function usePlayerLiveSupplements(p: UsePlayerLiveSupplementsParams) {
  const {
    open,
    current,
    chromiumDesktopClient,
    silkLikeClient,
    mobileLikeViewport,
    tvBrowser,
    videoRef,
    hlsRef,
    playlist,
    index,
  } = p;

  useEffect(() => {
    if (!open || !current) return;
    if (isAppleMobileWebKitDevice()) return;
    if (
      current.kind === "live" &&
      (chromiumDesktopClient ||
        (typeof navigator !== "undefined" &&
          isTvClassUserAgent(navigator.userAgent || "")))
    ) {
      return;
    }
    const video = videoRef.current;
    if (!video) return;
    const win = { n: 0, t0: 0 };
    const onWaiting = () => {
      const now = Date.now();
      if (now - win.t0 > 20_000) {
        win.n = 0;
        win.t0 = now;
      }
      win.n += 1;
      const h = hlsRef.current;
      if (!h?.levels?.length || win.n < 3) return;
      win.n = 0;
      tryCapAbrLower(h);
    };
    const reset = () => {
      win.n = 0;
      win.t0 = Date.now();
    };
    video.addEventListener("waiting", onWaiting);
    video.addEventListener("playing", reset);
    video.addEventListener("seeked", reset);
    return () => {
      video.removeEventListener("waiting", onWaiting);
      video.removeEventListener("playing", reset);
      video.removeEventListener("seeked", reset);
    };
  }, [open, current, chromiumDesktopClient, videoRef, hlsRef]);

  useEffect(() => {
    if (!open || !playlist || playlist.items.length < 2 || index < 0) return;
    if (silkLikeClient || mobileLikeViewport) return;
    const items = playlist.items;
    const n = items.length;

    if (playlist.kind === "series") return;

    const warmControllers: AbortController[] = [];
    const warm = (i: number) => {
      const u = items[i]?.url;
      if (!u) return;
      const ac = new AbortController();
      warmControllers.push(ac);
      const kill = setTimeout(() => ac.abort(), 12000);
      fetch(u, { cache: "no-store", signal: ac.signal })
        .catch(() => {})
        .finally(() => clearTimeout(kill));
    };
    warm((index + 1) % n);
    warm((index - 1 + n) % n);
    return () => {
      for (const ac of warmControllers) ac.abort();
    };
  }, [open, playlist, index, silkLikeClient, mobileLikeViewport, tvBrowser]);
}
