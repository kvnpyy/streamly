import { isTextInputTarget } from "@/lib/is-text-input-target";
import { TV_NAV_SEARCH_SELECTOR } from "@/lib/tv-nav-search-focus";
import { pickSpatialFocus, type SpatialDir } from "@/lib/tv-spatial-nav";
import { handleTvCatalogSpatialKeyDown } from "@/lib/tv-catalog-spatial-keydown";

function tvFocusables(root: HTMLElement): HTMLElement[] {
  return [
    ...root.querySelectorAll<HTMLElement>(
      '[data-tv-card-root]:not([disabled]):not([aria-hidden="true"])'
    ),
  ];
}

function activeCard(): HTMLElement | null {
  const active = document.activeElement as HTMLElement | null;
  return active?.closest<HTMLElement>("[data-tv-card-root]") ?? null;
}

function chromeRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-tv-chrome-bar]");
}

export function contentRoot(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-tv-content-root]");
}

function preferChromeSearch(chrome: HTMLElement): HTMLElement | null {
  return (
    chrome.querySelector<HTMLElement>(TV_NAV_SEARCH_SELECTOR) ??
    tvFocusables(chrome)[0] ??
    null
  );
}

function spatialDir(key: string): SpatialDir | null {
  if (key === "ArrowLeft") return "left";
  if (key === "ArrowRight") return "right";
  if (key === "ArrowUp") return "up";
  if (key === "ArrowDown") return "down";
  return null;
}

export function isContentTopEdge(card: HTMLElement, content: HTMLElement): boolean {
  const cards = tvFocusables(content).filter((el) => !chromeRoot()?.contains(el));
  if (cards.length === 0) return true;
  const candidates = cards.filter((el) => el !== card);
  if (candidates.length === 0) return true;
  return pickSpatialFocus(card, candidates, "up") == null;
}

export function handleTvChromeKeyDown(
  chrome: HTMLElement,
  content: HTMLElement | null,
  event: KeyboardEvent
) {
  const card = activeCard();
  if (!card || !chrome.contains(card)) return false;

  const items = tvFocusables(chrome);
  const idx = items.indexOf(card);
  if (idx < 0) return false;

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    event.stopPropagation();
    items[Math.max(0, idx - 1)]?.focus({ preventScroll: true });
    return true;
  }
  if (event.key === "ArrowRight") {
    event.preventDefault();
    event.stopPropagation();
    items[Math.min(items.length - 1, idx + 1)]?.focus({ preventScroll: true });
    return true;
  }
  if (event.key === "ArrowDown" && content) {
    event.preventDefault();
    event.stopPropagation();
    const contentCards = tvFocusables(content).filter((el) => !chrome.contains(el));
    const next =
      pickSpatialFocus(card, contentCards, "down") ?? contentCards[0] ?? null;
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return true;
  }
  return false;
}

export function handleTvLivingRoomSpatialCapture(event: KeyboardEvent) {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    return;
  }
  if (isTextInputTarget(event.target)) return;

  const chrome = chromeRoot();
  const content = contentRoot();
  const card = activeCard();
  if (!card) return;

  if (chrome && chrome.contains(card)) {
    handleTvChromeKeyDown(chrome, content, event);
    return;
  }

  if (!content || !content.contains(card)) return;

  if (event.key === "ArrowUp" && chrome && isContentTopEdge(card, content)) {
    event.preventDefault();
    event.stopPropagation();
    const target = preferChromeSearch(chrome);
    target?.focus({ preventScroll: true });
    return;
  }
}

export function handleTvFreeGridKeyDown(root: HTMLElement, event: KeyboardEvent) {
  const dir = spatialDir(event.key);
  if (!dir) return;
  if (isTextInputTarget(event.target)) return;
  const card = activeCard();
  if (!card || !root.contains(card)) return;
  const candidates = tvFocusables(root);
  const next = pickSpatialFocus(card, candidates, dir);
  if (!next) return;
  event.preventDefault();
  event.stopPropagation();
  next.focus({ preventScroll: true });
  next.scrollIntoView({ block: "nearest", inline: "nearest" });
}

export function handleTvContentCatalogKeyDown(
  catalogRoot: HTMLElement,
  event: KeyboardEvent
) {
  if (isTextInputTarget(event.target)) return;
  const chrome = chromeRoot();
  const card = activeCard();
  if (
    event.key === "ArrowUp" &&
    chrome &&
    card &&
    catalogRoot.contains(card) &&
    isContentTopEdge(card, catalogRoot)
  ) {
    event.preventDefault();
    event.stopPropagation();
    preferChromeSearch(chrome)?.focus({ preventScroll: true });
    return;
  }
  handleTvCatalogSpatialKeyDown(catalogRoot, event);
}