/** Catalog recents/favorites for CLS tests (cloud pull reveals rows). */

const poster = (n) => `/audit-fixtures/poster-${String(n).padStart(2, "0")}.png`;

export const MOCK_CLS_RECENTS = [
  {
    kind: "movie",
    id: 501,
    name: "Audit Film Continue",
    icon: poster(3),
    lastAt: Date.now(),
    addedAt: Date.now(),
    meta: { imdbId: "tt0000003", catalogPlaybackStarted: Date.now() },
  },
  {
    kind: "series",
    id: 901,
    name: "Audit Show Continue",
    icon: poster(4),
    lastAt: Date.now() - 1,
    addedAt: Date.now(),
    meta: { imdbId: "tt0000004", catalogPlaybackStarted: Date.now() },
  },
];

export const MOCK_CLS_FAVORITES = [
  {
    kind: "movie",
    id: 502,
    name: "Audit Film Fav",
    icon: poster(5),
    meta: { imdbId: "tt0000005" },
  },
  {
    kind: "series",
    id: 902,
    name: "Audit Show Fav",
    icon: poster(6),
    meta: { imdbId: "tt0000006" },
  },
];

export const MOCK_CLS_VOD_RESUME = {
  vodResumeSec: { "mock-account:movie:501": 420 },
  seriesProgress: {},
};