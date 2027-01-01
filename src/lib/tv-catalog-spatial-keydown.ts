import { isTextInputTarget } from "@/lib/is-text-input-target";

function focusables(root: HTMLElement): HTMLElement[] {
  return [
    ...root.querySelectorAll<HTMLElement>(
      '[data-tv-card-root]:not([disabled]):not([aria-hidden="true"])'
    ),
  ];
}

function rowIndex(el: HTMLElement, root: HTMLElement): number {
  const row = el.closest("[data-tv-shelf-row]");
  if (!row) return 0;
  const rows = [...root.querySelectorAll("[data-tv-shelf-row]")];
  return rows.indexOf(row as HTMLElement);
}

function indexInRow(el: HTMLElement): number {
  const row = el.closest("[data-tv-shelf-row]");
  if (!row) return 0;
  const cards = [
    ...row.querySelectorAll<HTMLElement>('[data-tv-card-root]:not([disabled])'),
  ];
  return cards.indexOf(el.closest("[data-tv-card-root]") as HTMLElement);
}

export function handleTvCatalogSpatialKeyDown(
  root: HTMLElement,
  event: KeyboardEvent
) {
  if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    return;
  }
  if (isTextInputTarget(event.target)) return;
  const active = document.activeElement as HTMLElement | null;
  if (!active?.closest("[data-tv-card-root]")) return;
  const cards = focusables(root);
  if (cards.length === 0) return;
  const current = active.closest<HTMLElement>("[data-tv-card-root]");
  if (!current) return;
  const idx = cards.indexOf(current);
  if (idx < 0) return;

  if (event.key === "ArrowLeft") {
    event.preventDefault();
    const next = cards[Math.max(0, idx - 1)];
    next?.focus({ preventScroll: false });
    next?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  if (event.key === "ArrowRight") {
    event.preventDefault();
    const next = cards[Math.min(cards.length - 1, idx + 1)];
    next?.focus({ preventScroll: false });
    next?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }

  const ri = rowIndex(current, root);
  const ci = indexInRow(current);
  const rows = new Map<number, HTMLElement[]>();
  for (const card of cards) {
    const r = rowIndex(card, root);
    if (!rows.has(r)) rows.set(r, []);
    rows.get(r)!.push(card);
  }
  const rowKeys = [...rows.keys()].sort((a, b) => a - b);
  const rowPos = rowKeys.indexOf(ri);
  if (rowPos < 0) return;

  if (event.key === "ArrowDown") {
    event.preventDefault();
    const nextRow = rowKeys[Math.min(rowKeys.length - 1, rowPos + 1)];
    const targetRow = rows.get(nextRow) ?? [];
    const target =
      targetRow[Math.min(ci, targetRow.length - 1)] ?? targetRow[0];
    target?.focus({ preventScroll: false });
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
    return;
  }
  if (event.key === "ArrowUp") {
    event.preventDefault();
    const prevRow = rowKeys[Math.max(0, rowPos - 1)];
    const targetRow = rows.get(prevRow) ?? [];
    const target =
      targetRow[Math.min(ci, targetRow.length - 1)] ?? targetRow[0];
    target?.focus({ preventScroll: false });
    target?.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
}