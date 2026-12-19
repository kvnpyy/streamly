/**
 * Standard short-EPG row count for "now playing" lookups.
 * Use this in React Query keys so discovery, browse, search, and tiles dedupe.
 */
export const SHORT_EPG_NOW_PLAYING_LIMIT = 2;

const HOUR_MS = 60 * 60 * 1000;

/**
 * Per-channel "now playing" title (browser IndexedDB + server title cache).
 * Most guide slots run 30 minutes to several hours; 4h avoids refetching
 * the same block all day while still refreshing across dayparts.
 */
export const EPG_CACHE_TTL_MS = 4 * HOUR_MS;

/**
 * Trending-on-TV assembled shelf (server in-memory response cache).
 * Short TTL so ended programmes drop off without waiting on per-title cache.
 */
export const TRENDING_ON_TV_RESPONSE_TTL_MS = 20 * 60 * 1000;

/** Cold Live page: max wait for shelf EPG hints before the first trending request. */
export const TRENDING_ON_TV_SHELF_HINT_WAIT_MS = 400;
