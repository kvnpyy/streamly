/**
 * Shared mock catalog data for UI audit screenshots and Playwright tests.
 */

export const MOCK_CREDS = {
  server: "http://mock-panel.local",
  username: "demo",
  password: "demo",
};

/** NextAuth session JSON for Sources mode UI audits. */
export const MOCK_AUTH_SESSION = {
  user: {
    email: "audit@streamly.test",
    name: "Audit User",
  },
  expires: "2099-01-01T00:00:00.000Z",
};

const POSTER = (n) => `/audit-fixtures/poster-${String(n).padStart(2, "0")}.png`;
export const AUDIT_BACKDROP = "/audit-fixtures/backdrop-hero.png";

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

const VOD_COUNT_BY_CAT = { "10": 3, "20": 3, "30": 3, "40": 3 };
const LIVE_COUNT_BY_CAT = { "1": 6, "2": 6, "3": 6, "4": 6, "5": 6 };

export const MOCK_VOD_SLIM = {
  categories: MOCK_VOD_CATEGORIES,
  countByCategoryId: VOD_COUNT_BY_CAT,
};

export const MOCK_SERIES_SLIM = {
  categories: MOCK_VOD_CATEGORIES,
  countByCategoryId: VOD_COUNT_BY_CAT,
};

export const MOCK_LIVE_CATEGORIES = [
  { category_id: "1", category_name: "Entertainment", parent_id: 0 },
  { category_id: "2", category_name: "News", parent_id: 0 },
  { category_id: "3", category_name: "Sports", parent_id: 0 },
  { category_id: "4", category_name: "Movies", parent_id: 0 },
  { category_id: "5", category_name: "Kids", parent_id: 0 },
];

export const MOCK_LIVE_STREAMS = Array.from({ length: 30 }, (_, i) => ({
  stream_id: 1001 + i,
  name: `Audit Channel ${i + 1}`,
  category_id: String(1 + (i % 5)),
  stream_icon: POSTER((i % 12) + 1),
  num: i + 1,
  stream_type: "live",
  epg_channel_id: `audit-ch-${1001 + i}`,
  added: "",
  custom_sid: "",
  tv_archive: 0,
  direct_source: "",
  tv_archive_duration: 0,
}));

/** Long list fixture for window-scroll virtual list checks. */
export function mockLiveStreams500() {
  return Array.from({ length: 500 }, (_, i) => ({
    stream_id: 3000 + i,
    name: `Audit Channel ${i + 1}`,
    category_id: "1",
    stream_icon: POSTER((i % 12) + 1),
    num: i + 1,
    stream_type: "live",
    epg_channel_id: `audit-ch-${3000 + i}`,
    added: "",
    custom_sid: "",
    tv_archive: 0,
    direct_source: "",
    tv_archive_duration: 0,
  }));
}

export function mockShortEpgListings(streamId) {
  const now = Math.floor(Date.now() / 1000);
  const hour = 3600;
  return [
    {
      id: `${streamId}-1`,
      title: "Live evening news",
      start: String(now - hour),
      end: String(now + hour),
      description: "Audit EPG fixture",
    },
    {
      id: `${streamId}-2`,
      title: "Featured programme",
      start: String(now + hour),
      end: String(now + hour * 3),
      description: "Audit EPG fixture",
    },
  ];
}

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

export const MOCK_TMDB_CAST = [
  {
    id: 1,
    name: "Audit Lead",
    character: "Host",
    profileUrl: "/audit-fixtures/poster-08.png",
  },
  {
    id: 2,
    name: "Audit Co-Star",
    character: "Partner",
    profileUrl: "/audit-fixtures/poster-09.png",
  },
];

export function mockAuditIptvSeriesInfo(seriesId = 901) {
  const mkSeason = (season, count, idBase) =>
    Array.from({ length: count }, (_, i) => ({
      id: String(idBase + i),
      episode_num: i + 1,
      season: String(season),
      title: `Season ${season} · Episode ${i + 1}`,
      container_extension: "mp4",
      info: {
        duration_secs: 2400,
        movie_image: POSTER((i % 12) + 1),
      },
    }));
  return {
    info: {
      series_id: seriesId,
      name: "Audit Harbor Line",
      cover: POSTER(1),
      backdrop_path: [AUDIT_BACKDROP],
      plot:
        "IPTV audit synopsis that must stay visible above the season picker when a series title page opens on mobile.",
      genre: "Drama",
      rating: "8.7",
      releaseDate: "2019",
      category_id: "10",
    },
    episodes: {
      "1": mkSeason(1, 10, 9100),
      "2": mkSeason(2, 8, 9200),
      "3": mkSeason(3, 6, 9300),
    },
  };
}

export function mockCatalogMetadata(kind = "movie", imdbId = "tt1234567") {
  const isSeries = kind === "series";
  const seriesName =
    imdbId === "tt0903747" ? "90 Day: Florida" : "Audit Series Prime";
  return {
    kind,
    matched: true,
    imdbId,
    tmdbId: isSeries ? "1396" : "550",
    name: isSeries ? seriesName : "Audit Film 1",
    year: isSeries ? "2019" : "2024",
    poster: POSTER(isSeries ? 2 : 1),
    background: AUDIT_BACKDROP,
    synopsis:
      "A cinematic audit fixture with enough synopsis text to fill the hero billboard and detail layout naturally.",
    rating: "8.4",
    genres: ["Action", "Thriller", "Drama"],
    source: "tmdb",
    director: isSeries ? null : "Audit Director",
    creators: isSeries ? ["Audit Creator"] : undefined,
    trailerYoutubeKey: "dQw4w9WgXcQ",
    similar: [
      {
        imdbId: "tt0137523",
        title: "Audit Similar A",
        year: "2020",
        poster: POSTER(10),
        rating: "7.8",
      },
      {
        imdbId: "tt0111161",
        title: "Audit Similar B",
        year: "2019",
        poster: POSTER(11),
        rating: "8.1",
      },
    ],
    episodes: isSeries
      ? [
          {
            season: 1,
            episode: 1,
            title: "Pilot",
            overview: "Season one opens with a destination wedding and a long-distance twist.",
            released: "2024-01-14",
            thumbnail: POSTER(3),
            runtimeMinutes: 52,
          },
          {
            season: 1,
            episode: 2,
            title: "Aftermath",
            overview: "Fallout continues.",
            released: "2024-01-21",
            thumbnail: null,
            runtimeMinutes: 47,
          },
          {
            season: 1,
            episode: 3,
            title: "Crossroads",
            overview: "Choices matter.",
            thumbnail: POSTER(5),
            runtimeMinutes: 49,
          },
          {
            season: 2,
            episode: 1,
            title: "Return",
            overview: "Season two begins.",
            thumbnail: POSTER(6),
            runtimeMinutes: 54,
          },
          {
            season: 2,
            episode: 2,
            title: "Reckoning",
            overview: "Stakes rise.",
            thumbnail: POSTER(7),
            runtimeMinutes: 51,
            released: "2025-03-01",
          },
          {
            season: 2,
            episode: 3,
            title: "Unaired future",
            overview: "Hidden from Sources detail until aired.",
            released: "2099-12-31",
            thumbnail: null,
            runtimeMinutes: 45,
          },
        ]
      : undefined,
  };
}

const SCREENSHOT_MOVIE_TITLES = [
  "Neon Harbor",
  "Glass Meridian",
  "Salt and Ember",
  "North of Sundown",
  "The Quiet Circuit",
  "Blue Terminal",
  "Marigold Alley",
  "Winter Signal",
  "Deep Current",
  "Paper Comet",
];

const SCREENSHOT_SERIES_TITLES = [
  "Harbor Line",
  "Glass District",
  "Signal House",
  "Sundown Yard",
  "Circuit Nine",
  "Marigold Court",
  "Winter Index",
  "Current Fall",
  "Paper Orbit",
  "Quiet Harbor",
];

export function mockCatalogSourcesShelvesForScreenshot(kind = "movie") {
  const names = kind === "series" ? SCREENSHOT_SERIES_TITLES : SCREENSHOT_MOVIE_TITLES;
  const label = kind === "series" ? "Show" : "Film";
  const mk = (i, title, withBackdrop = false) => ({
    imdbId: `tt${kind === "series" ? "9" : "0"}${String(i).padStart(6, "0")}`,
    title: title ?? `${label} ${i}`,
    year: String(2018 + (i % 5)),
    poster: POSTER((i % 12) + 1),
    backdrop: withBackdrop ? AUDIT_BACKDROP : undefined,
    rating: "8.1",
  });
  return {
    trending: names.map((title, i) => mk(i + 1, title, i === 0)),
    top: Array.from({ length: 8 }, (_, i) =>
      mk(i + 20, `${names[i % names.length]}: Redux`)
    ),
    genreShelves: [
      {
        genre: "Action",
        items: [mk(1, "Rogue Meridian"), mk(2, "Steel Orchard")],
      },
      {
        genre: "Comedy",
        items: [mk(3, "Sidecar Summer"), mk(4, "Loft Party")],
      },
    ],
  };
}

export function mockCatalogSourcesShelves(kind = "movie") {
  const label = kind === "series" ? "Show" : "Film";
  const mk = (i, genrePrefix) => ({
    imdbId: `tt${kind === "series" ? "9" : "0"}${String(i).padStart(6, "0")}`,
    title: `${genrePrefix ?? "Audit"} ${label} ${i}`,
    year: String(2018 + (i % 5)),
    poster: POSTER((i % 12) + 1),
    rating: "8.1",
  });
  return {
    trending: Array.from({ length: 10 }, (_, i) => mk(i + 1)),
    top: Array.from({ length: 8 }, (_, i) => mk(i + 20)),
    genreShelves: [
      { genre: "Action", items: [mk(1, "Action"), mk(2, "Action")] },
      { genre: "Comedy", items: [mk(3, "Comedy"), mk(4, "Comedy")] },
    ],
  };
}

export { LIVE_COUNT_BY_CAT };