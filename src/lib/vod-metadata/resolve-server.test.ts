import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";

vi.mock("server-only", () => ({}));

const resolveTmdbMetadata = vi.fn();
const fetchCinemetaMeta = vi.fn();
const resolveCinemetaByTitle = vi.fn();
const readMetadataCache = vi.fn(async (_key: string) => null);
const writeMetadataCache = vi.fn(async (_key: string, _payload: object) => undefined);

vi.mock("@/lib/vod-metadata/tmdb-enrich", () => ({
  resolveTmdbMetadata: (...args: unknown[]) => resolveTmdbMetadata(...args),
  mergeMetadataTmdbPrimary: (
    tmdb: { matched: boolean; poster: string | null },
    cinemeta: { matched: boolean; poster: string | null } | null
  ) => ({
    ...cinemeta,
    ...tmdb,
    poster: tmdb.poster || cinemeta?.poster || null,
    matched: true,
    source: "tmdb",
  }),
}));

vi.mock("@/lib/vod-metadata/cinemeta", () => ({
  fetchCinemetaMeta: (...args: unknown[]) => fetchCinemetaMeta(...args),
  cinemetaMetaToCatalog: () => ({
    kind: "movie",
    matched: true,
    imdbId: "tt1234567",
    tmdbId: null,
    name: "Cinemeta title",
    year: "2020",
    poster: "cine-poster",
    background: null,
    synopsis: "cine",
    rating: null,
    genres: [],
    source: "cinemeta",
  }),
  resolveCinemetaByTitle: (...args: unknown[]) => resolveCinemetaByTitle(...args),
  findNextEpisode: () => null,
}));

vi.mock("@/lib/vod-metadata/cache", () => ({
  metadataCacheKey: () => "k",
  readMetadataCache: (key: string) => readMetadataCache(key),
  writeMetadataCache: (key: string, payload: object) => writeMetadataCache(key, payload),
}));

describe("resolveVodCatalogMetadata TMDB primary", () => {
  const env = process.env;

  beforeEach(() => {
    vi.resetModules();
    process.env = { ...env, TMDB_API_TOKEN: "test-token" };
    resolveTmdbMetadata.mockResolvedValue({
      kind: "movie",
      matched: true,
      imdbId: "tt1234567",
      tmdbId: "99",
      name: "TMDB title",
      year: "2020",
      poster: "tmdb-poster",
      background: "tmdb-bg",
      synopsis: "tmdb",
      rating: "8",
      genres: ["Action"],
      source: "tmdb",
    });
    fetchCinemetaMeta.mockResolvedValue({});
  });

  afterEach(() => {
    process.env = env;
    vi.clearAllMocks();
  });

  it("merges with TMDB art when token is set", async () => {
    const { resolveVodCatalogMetadata } = await import("./resolve-server");
    const out = await resolveVodCatalogMetadata({
      kind: "movie",
      title: "Test",
      imdbId: "tt1234567",
    });
    expect(resolveTmdbMetadata).toHaveBeenCalled();
    expect(out.poster).toBe("tmdb-poster");
    expect(out.background).toBe("tmdb-bg");
    expect(out.source).toBe("tmdb");
  });

});

describe("resolveVodCatalogMetadata without TMDB token", () => {
  beforeEach(async () => {
    vi.resetModules();
    process.env.TMDB_API_TOKEN = "";
    resolveTmdbMetadata.mockClear();
  });

  it("uses Cinemeta only when token is missing", async () => {
    const { resolveVodCatalogMetadata } = await import("./resolve-server");
    const out = await resolveVodCatalogMetadata({
      kind: "movie",
      title: "Test",
      imdbId: "tt1234567",
    });
    expect(resolveTmdbMetadata).not.toHaveBeenCalled();
    expect(out.poster).toBe("cine-poster");
    expect(out.source).toBe("cinemeta");
  });
});