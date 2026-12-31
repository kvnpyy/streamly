"use client";

import { isTextInputTarget } from "@/lib/is-text-input-target";
import { liveChannelFlipKeyDelta } from "@/lib/player-control-target";
import { usePlayerOpen } from "@/lib/use-player-open";
import { usePlayer } from "@/store/player";
import { useEffect } from "react";

/**
 * When live playback is open, channel up/down works from the browse page
 * (not only when the video surface is focused).
 */
export function useLiveBrowseChannelZap(enabled: boolean) {
  const playerOpen = usePlayerOpen();
  const flip = usePlayer((s) => s.flip);
  const playlistKind = usePlayer((s) => s.playlist?.kind);

  useEffect(() => {
    if (!enabled || !playerOpen || playlistKind !== "live") return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (isTextInputTarget(e.target)) return;
      const delta = liveChannelFlipKeyDelta(e.key, e.keyCode);
      if (delta == null) return;
      e.preventDefault();
      flip(delta);
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [enabled, playerOpen, playlistKind, flip]);
}