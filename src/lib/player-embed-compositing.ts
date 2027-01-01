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

export type EmbedCompositingViolation = {
  tag: string;
  prop: "transform" | "filter" | "will-change";
  value: string;
};