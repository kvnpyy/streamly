/**
 * Shared mock catalog data for UI audit screenshots and Playwright tests.
 */

export const MOCK_CREDS = {
  server: "http://mock-panel.local",
  username: "demo",
  password: "demo",
};

const POSTER = (n) => `/audit-fixtures/poster-${String(n).padStart(2, "0")}.svg`;
export const AUDIT_BACKDROP = "/audit-fixtures/backdrop-hero.svg";

export const MOCK_VOD_CATEGORIES = [
  { category_id: "10", category_name: "Action", parent_id: 0 },
  { category_id: "20", category_name: "Comedy", parent_id: 0 },
  { category_id: "30", category_name: "Drama", parent_id: 0 },
  { category_id: "40", category_name: "Sci-Fi", parent_id: 0 },
];

export const MOCK_VOD_ITEMS = Array.from({ length: 12 }, (_, i) => ({
  stream_id: 501 + i,
  name: `Audit Film ${i + 1}`,
  category_id: String(10 + (i % 4) * 10),
  stream_icon: POSTER(i + 1),
  rating: String(7 + (i % 3) * 0.5),
  year: String(2018 + (i % 7)),
  container_extension: "mp4",
  stream_type: "movie",
  added: "",
  num: i + 1,
}));

export const MOCK_SERIES_ITEMS = Array.from({ length: 12 }, (_, i) => ({
  series_id: 901 + i,
  name: `Audit Series ${i + 1}`,
  category_id: String(10 + (i % 4) * 10),
  cover: POSTER(i + 1),
  rating: String(8 - (i % 4) * 0.3),
  year: String(2019 + (i % 5)),
  category_name: "",
  last_modified: "",
  num: i + 1,
}));

export const MOCK_VOD_SLIM = {
  categories: MOCK_VOD_CATEGORIES,
  countByCategoryId: { "10": 3, "20": 3, "30": 3, "40": 3 },
};

export const MOCK_SERIES_SLIM = {
  categories: MOCK_VOD_CATEGORIES,
  countByCategoryId: { "10": 3, "20": 3, "30": 3, "40": 3 },
};

export const MOCK_LIVE_CATEGORIES = [
  { category_id: "1", category_name: "Entertainment", parent_id: 0 },
  { category_id: "2", category_name: "News", parent_id: 0 },
  { category_id: "3", category_name: "Sports", parent_id: 0 },
  { category_id: "4", category_name: "Movies", parent_id: 0 },
];

export const MOCK_LIVE_STREAMS = Array.from({ length: 12 }, (_, i) => ({
  stream_id: 101 + i,
  name: `Audit Channel ${i + 1}`,
  category_id: String(1 + (i % 4)),
  stream_icon: POSTER((i % 12) + 1),
  num: i + 1,
  stream_type: "live",
  epg_channel_id: "",
  added: "",
  custom_sid: "",
  tv_archive: 0,
  direct_source: "",
  tv_archive_duration: 0,
}));

function movieShelfDto(m) {
  return {
    id: m.stream_id,
    href: `/app/movies/${m.stream_id}`,
    poster: m.stream_icon,
    title: m.name,
    subtitle: m.year,
    rating: m.rating,
    container_extension: "mp4",
  };
}

function seriesShelfDto(s) {
  return {
    id: s.series_id,
    href: `/app/series/${s.series_id}`,
    poster: s.cover,
    title: s.name,
    subtitle: s.year,
    rating: s.rating,
  };
}

export function mockVodDiscoveryShelves(kind) {
  const dto =
    kind === "movie"
      ? MOCK_VOD_ITEMS.map(movieShelfDto)
      : MOCK_SERIES_ITEMS.map(seriesShelfDto);
  const genreShelves = MOCK_VOD_CATEGORIES.map((c, idx) => ({
    categoryId: c.category_id,
    title: c.category_name,
    items: dto.slice(idx * 3, idx * 3 + 3),
  }));
  return {
    topRated: dto,
    newlyAdded: dto,
    forYou: dto.slice(0, 6),
    trending: dto,
    genreShelves,
    trendingSynced: true,
  };
}

export function mockLiveShelfBatch(limit = 6) {
  return MOCK_LIVE_CATEGORIES.map((c) => ({
    id: String(c.category_id),
    title: c.category_name,
    preview: MOCK_LIVE_STREAMS.filter(
      (s) => String(s.category_id) === String(c.category_id)
    ).slice(0, limit),
    total: MOCK_LIVE_STREAMS.filter(
      (s) => String(s.category_id) === String(c.category_id)
    ).length,
  }));
}

export function mockCatalogMetadata(kind = "movie") {
  return {
    kind,
    matched: true,
    imdbId: "tt1234567",
    tmdbId: "550",
    name: "Audit Film 1",
    year: "2024",
    poster: POSTER(1),
    background: AUDIT_BACKDROP,
    synopsis:
      "A cinematic audit fixture with enough synopsis text to fill the hero billboard and detail layout naturally.",
    rating: "8.4",
    genres: ["Action", "Thriller", "Drama"],
    source: "tmdb",
    episodes:
      kind === "series"
        ? [
            { season: 1, episode: 1, title: "Pilot" },
            { season: 1, episode: 2, title: "Aftermath" },
            { season: 2, episode: 1, title: "Return" },
          ]
        : undefined,
  };
}