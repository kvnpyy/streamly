"use client";

import { useTvBrowser } from "@/components/TvBrowserProvider";
import { isTextInputTarget } from "@/lib/is-text-input-target";
import {
  isTvRemoteBackKey,
  shouldHandleTvSettingsBackKey,
} from "@/lib/tv-settings-back-key";
import { pickSpatialFocus, type SpatialDir } from "@/lib/tv-spatial-nav";
import { cn } from "@/lib/utils";
import { type HTMLAttributes, useEffect, useRef } from "react";

export type TvSpatialGridProps = HTMLAttributes<HTMLDivElement> & {
  spatialFromInputs?: boolean;
  onRemoteBack?: () => void;
};

export function TvSpatialGrid({
  className,
  children,
  spatialFromInputs = false,
  onRemoteBack,
  ...rest
}: TvSpatialGridProps) {
  const ref = useRef<HTMLDivElement>(null);
  const tv = useTvBrowser();

  useEffect(() => {
    if (!tv) return;
    const root = ref.current;
    if (!root) return;

    const dirFromKey = (k: string): SpatialDir | null => {
      if (k === "ArrowLeft") return "left";
      if (k === "ArrowRight") return "right";
      if (k === "ArrowUp") return "up";
      if (k === "ArrowDown") return "down";
      return null;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (
        onRemoteBack &&
        isTvRemoteBackKey(e.key) &&
        !e.defaultPrevented &&
        shouldHandleTvSettingsBackKey(e.target)
      ) {
        const active = document.activeElement as HTMLElement | null;
        const focusInSubview =
          !active ||
          active === document.body ||
          active === document.documentElement ||
          root.contains(active);
        if (focusInSubview) {
          e.preventDefault();
          onRemoteBack();
          return;
        }
      }

      const dir = dirFromKey(e.key);
      if (!dir) return;

      const active = document.activeElement as HTMLElement | null;
      if (!active || active === document.body || active === document.documentElement) {
        const first = root.querySelector<HTMLElement>(
          '[data-tv-card-root]:not([disabled])'
        );
        if (first) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (!root.contains(active)) return;
      if (!spatialFromInputs && isTextInputTarget(active)) {
        return;
      }

      const currentCard = active.closest<HTMLElement>("[data-tv-card-root]");
      if (!currentCard || !root.contains(currentCard)) return;

      // Horizontal navigation within a shelf row is handled by TvShelf itself
      // (sibling traversal). Let it through so TvShelf's listener can act.
      if (
        (dir === "left" || dir === "right") &&
        currentCard.closest("[data-tv-shelf-row]")
      ) {
        return;
      }

      const curRect = currentCard.getBoundingClientRect();
      const curCy = curRect.top + curRect.height / 2;

      /**
       * Performance: do NOT query the entire grid — only cards within ±1.5 viewport
       * heights vertically. This limits candidates to ~3-4 visible shelves (~100-150
       * cards) instead of thousands. Horizontally-scrolled-but-nearby cards in the
       * same shelf always qualify (|ey - curCy| ≈ 0).
       *
       * Also skip getComputedStyle — it forces a style recalculation per element.
       * Checking rect dimensions is sufficient and much cheaper.
       */
      const vRange = window.innerHeight * 1.5;

      const candidates = Array.from(
        root.querySelectorAll<HTMLElement>("[data-tv-card-root]")
      ).filter((el) => {
        if (el === currentCard) return false;
        const r = el.getBoundingClientRect();
        if (r.width < 4 || r.height < 4) return false;
        // Limit vertical search radius — cards far offscreen are irrelevant
        const ey = r.top + r.height / 2;
        return Math.abs(ey - curCy) < vRange;
      });

      if (candidates.length === 0) return;

      const next = pickSpatialFocus(currentCard, candidates, dir);
      if (next) {
        e.preventDefault();
        next.focus();
        // Scroll the focused element into view if it's off-screen vertically
        next.scrollIntoView({ block: "nearest", behavior: "smooth" });
      }
    };

    const onWindowKeyDown = (e: KeyboardEvent) => {
      if (!onRemoteBack || !isTvRemoteBackKey(e.key)) return;
      if (!shouldHandleTvSettingsBackKey(e.target)) return;
      const active = document.activeElement as HTMLElement | null;
      if (
        active &&
        active !== document.body &&
        active !== document.documentElement
      ) {
        return;
      }
      e.preventDefault();
      onRemoteBack();
    };

    root.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keydown", onWindowKeyDown, true);
    return () => {
      root.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keydown", onWindowKeyDown, true);
    };
  }, [tv, spatialFromInputs, onRemoteBack]);

  return (
    <div ref={ref} className={cn(className)} {...rest}>
      {children}
    </div>
  );
}
