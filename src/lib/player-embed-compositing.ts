/**
 * CSS class on the player shell while cross-origin embed VOD plays. Keeps the
 * iframe subtree free of transform/filter compositing (Tizen / TV WebKit).
 */
export const PLAYER_EMBED_PLAYBACK_ROOT_CLASS = "player-embed-playback-root";

/** Stage wrapper in {@link PlayerEmbedSurface} — guarded by shift-left tests. */
export const EMBED_STAGE_DATA_ATTR = "data-embed-stage";