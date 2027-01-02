"use client";

import { useTvBrowser } from "@/components/TvBrowserProvider";
import { isTextInputTarget } from "@/lib/is-text-input-target";
import {
  applyTvSearchNavRestoreFocus,
  reinforceTvSearchNavFocus,
  runTvSearchNavRestoreBeforeAutofocus,
  shouldDeferTvLivingRoomAutofocus,
} from "@/lib/tv-search-nav-autofocus";
import { pickTvLivingRoomAutofocusTarget } from "@/lib/tv-living-room-autofocus";
import { cn } from "@/lib/utils";
import { usePathname } from "next/navigation";
import { type ReactNode, useCallback, useEffect, useRef } from "react";

type TvFocusRootProps = {
  children: ReactNode;
  className?: string;
  /** Auto-focus the first focusable tile when this view opens. */
  autoFocus?: boolean;
  resolveAutofocus?: (root: HTMLElement) => HTMLElement | null;
};

/**
 * Living-room focus helper: highlights the D-pad / smart-cursor target and
 * focuses the first tile when a TV screen opens.
 */
export function TvFocusRoot({
  children,
  className,
  autoFocus = true,
  resolveAutofocus,
}: TvFocusRootProps) {
  const ref = useRef<HTMLDivElement>(null);
  const didAutoFocusRef = useRef(false);
  const restoreRafRef = useRef(0);
  const tv = useTvBrowser();
  const pathname = usePathname();

  const attachRoot = useCallback(
    (node: HTMLDivElement | null) => {
      ref.current = node;
      if (restoreRafRef.current) {
        window.cancelAnimationFrame(restoreRafRef.current);
        restoreRafRef.current = 0;
      }
      if (!node || !tv || !autoFocus) return;
      if (!shouldDeferTvLivingRoomAutofocus()) return;
      didAutoFocusRef.current = false;
      restoreRafRef.current = window.requestAnimationFrame(() => {
        restoreRafRef.current = 0;
        if (!runTvSearchNavRestoreBeforeAutofocus()) return;
        applyTvSearchNavRestoreFocus();
        didAutoFocusRef.current = true;
        window.requestAnimationFrame(() => reinforceTvSearchNavFocus());
      });
    },
    [tv, autoFocus, pathname, resolveAutofocus]
  );

  useEffect(() => {
    if (!tv || !autoFocus || didAutoFocusRef.current) return;
    const root = ref.current;
    if (!root) return;

    const pick =
      resolveAutofocus ?? pickTvLivingRoomAutofocusTarget;

    const id = window.requestAnimationFrame(() => {
      if (isTextInputTarget(document.activeElement)) return;
      if (runTvSearchNavRestoreBeforeAutofocus()) {
        applyTvSearchNavRestoreFocus();
        didAutoFocusRef.current = true;
        window.requestAnimationFrame(() => reinforceTvSearchNavFocus());
        return;
      }
      const first = pick(root);
      if (first && document.activeElement !== first) {
        first.focus({ preventScroll: true });
        didAutoFocusRef.current = true;
      }
    });
    return () => window.cancelAnimationFrame(id);
  }, [tv, autoFocus, pathname, resolveAutofocus]);

  useEffect(() => {
    if (!tv) return;
    const root = ref.current;
    if (!root) return;

    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target?.closest("[data-tv-card-root]")) return;
      root
        .querySelectorAll("[data-tv-focused]")
        .forEach((el) => el.removeAttribute("data-tv-focused"));
      const card = target.closest<HTMLElement>("[data-tv-card-root]");
      card?.setAttribute("data-tv-focused", "true");
    };

    root.addEventListener("focusin", onFocusIn, true);
    return () => root.removeEventListener("focusin", onFocusIn, true);
  }, [tv]);

  return (
    <div ref={attachRoot} className={cn("tv-focus-root", className)}>
      {children}
    </div>
  );
}
