import { describe, expect, it, vi } from "vitest";
import { resolveVideoProvidersForCatalog } from "@/lib/video-providers/resolve";

vi.mock("@/lib/video-providers/store", () => ({
  listVideoProviders: async () => [
    {
      id: "p1",
      providerName: "HLS",
      kind: "hls",
      baseUrlTemplate: "https://media.example.internal/hls/{tmdb_id}/master.m3u8",
      tvUrlTemplate: "https://media.example.internal/hls/{tmdb_id}/s{season}/e{episode}/master.m3u8",
      priorityWeight: 100,
      isActive: true,
      healthCheckMediaId: "550",
      lastStatus: "up",
      lastLatencyMs: 10,
      lastCheckedAt: null,
      uptimeRing: "",
      uptimeSuccessCount: 0,
      uptimeWindowCount: 0,
      consecutiveFailures: 0,
      embedSandbox: true,
      createdAt: new Date(),
      updatedAt: new Date(),
    },
  ],
}));

vi.mock("@/lib/vod-metadata/cinemeta", () => ({
  fetchCinemetaMeta: vi.fn(async () => ({ id: "tt0137523" })),
  cinemetaMetaToCatalog: vi.fn(() => ({ tmdbId: "550" })),
}));

describe("resolveVideoProvidersForCatalog cinemeta", () => {
  it("fills tmdb from cinemeta when client omits ids", async () => {
    const rows = await resolveVideoProvidersForCatalog(
      { kind: "movie", imdbId: "tt0137523" },
      {}
    );
    expect(rows[0]?.url).toContain("550");
  });
});