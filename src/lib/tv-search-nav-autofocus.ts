import {
  acknowledgeTvSearchNavFocusRestore,
  isTvSearchNavFocusPending,
  queryTvSearchNavFocusTarget,
  tryFocusTvSearchNav,
} from "@/lib/tv-nav-search-focus";

export function shouldDeferTvLivingRoomAutofocus(): boolean {
  return isTvSearchNavFocusPending();
}

/** Skip hero/hub first-tile autofocus while a Search restore is pending. */
export function runTvSearchNavRestoreBeforeAutofocus(): boolean {
  return isTvSearchNavFocusPending();
}

export function applyTvSearchNavRestoreFocus(): void {
  if (!isTvSearchNavFocusPending()) return;
  tryFocusTvSearchNav();
}

/** Re-apply Search focus after layout autofocus runs; clears the pending flag when stable. */
export function reinforceTvSearchNavFocus(): void {
  if (!isTvSearchNavFocusPending()) return;
  tryFocusTvSearchNav();
  const target = queryTvSearchNavFocusTarget();
  const active = document.activeElement;
  if (
    target &&
    active &&
    (active === target || target.contains(active))
  ) {
    acknowledgeTvSearchNavFocusRestore();
  }
}