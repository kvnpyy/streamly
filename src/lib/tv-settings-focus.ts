import { pickTvLivingRoomAutofocusTarget } from "@/lib/tv-living-room-autofocus";

export function pickTvSettingsSubviewAutofocusTarget(
  root: HTMLElement
): HTMLElement | null {
  const rename = root.querySelector<HTMLElement>(
    "[data-tv-settings-rename-input]"
  );
  if (rename) return rename;
  const deleteConfirm = root.querySelector<HTMLElement>(
    "[data-tv-settings-delete-confirm]"
  );
  if (deleteConfirm) return deleteConfirm;
  const cards = root.querySelectorAll<HTMLElement>(
    '[data-tv-card-root]:not([disabled]):not([aria-hidden="true"])'
  );
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (card.hasAttribute("data-tv-settings-back")) continue;
    return card;
  }
  return root.querySelector<HTMLElement>("[data-tv-settings-back]");
}

export function pickTvSettingsMenuAutofocusTarget(
  root: HTMLElement,
  menuItem: string | null
): HTMLElement | null {
  if (menuItem) {
    const tile = root.querySelector<HTMLElement>(
      `[data-tv-settings-menu-item="${menuItem}"]`
    );
    if (tile) return tile;
  }
  return pickTvLivingRoomAutofocusTarget(root);
}