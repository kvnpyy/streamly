export function pickTvLivingRoomAutofocusTarget(
  root: HTMLElement
): HTMLElement | null {
  const chromeBar = root.querySelector("[data-tv-chrome-bar]");
  const cards = root.querySelectorAll<HTMLElement>(
    '[data-tv-card-root]:not([disabled])'
  );
  for (let i = 0; i < cards.length; i++) {
    const card = cards[i];
    if (chromeBar && chromeBar.contains(card)) continue;
    return card;
  }
  return null;
}