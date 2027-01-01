import { readFileSync } from "node:fs";
import path from "node:path";

/**
 * CSS class on the player shell while cross-origin embed VOD plays. Keeps the
 * iframe subtree free of transform/filter compositing (Tizen / TV WebKit).
 */
export const PLAYER_EMBED_PLAYBACK_ROOT_CLASS = "player-embed-playback-root";

/** Stage wrapper in {@link PlayerEmbedSurface} — guarded by compositing tests. */
export const EMBED_STAGE_DATA_ATTR = "data-embed-stage";

/** Samsung Internet on Tizen — Chromium 76-class TV layout. */
export const TIZEN_SAMSUNG_BROWSER_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/76.0.3809.146 TV Safari/537.36";

const GLOBALS_CSS = path.join(process.cwd(), "src/app/globals.css");

export function readPlayerEmbedFlattenCss(): string {
  const css = readFileSync(GLOBALS_CSS, "utf8");
  const needle = `.${PLAYER_EMBED_PLAYBACK_ROOT_CLASS}`;
  const start = css.indexOf(needle);
  if (start < 0) return "";
  const end = css.indexOf("\n.player-ios-surface", start);
  return end > start ? css.slice(start, end).trim() : "";
}

export type EmbedCompositingViolation = {
  tag: string;
  prop: "transform" | "filter" | "will-change";
  value: string;
};