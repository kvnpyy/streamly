import { describe, expect, it, vi } from "vitest";

vi.mock("@/lib/stream-sources/resolve-for-session", () => ({
  resolveCatalogPlaybackForSession: vi.fn(async () => [
    {
      url: "https://addon.example/stream",
      sourceId: "addon-1",
      sourceName: "Addon",
      qualityScore: 100,
      latencyMs: 1,
    },
  ]),
}));

vi.mock("@/lib/video-providers/resolve", () => ({
  resolveVideoProvidersForCatalog: vi.fn(async () => [
    {
      providerId: "vp1",
      kind: "hls",
      url: "https://media.example.internal/hls/550/master.m3u8",
      providerName: "HLS",
      latencyMs: 1,
      priorityWeight: 100,
      healthDown: false,
      embedSandbox: true,
    },
  ]),
  videoProvidersToPlaybackStreams: vi.fn((rows) =>
    rows.map((r: { url: string; providerName: string; providerId: string }) => ({
      url: r.url,
      sourceId: r.providerId,
      sourceName: r.providerName,
      qualityScore: 100,
      latencyMs: 1,
    }))
  ),
}));

vi.mock("@/lib/stream-sources/settings", () => ({
  readStreamSourcesSiteOptions: async () => ({
    iptvFallbackEnabled: true,
    braveEmbedProxyEnabled: false,
  }),
}));

import { resolveSharedPlayback } from "@/lib/stream-sources/playback-resolve";
import { resolveVideoProvidersForCatalog } from "@/lib/video-providers/resolve";

describe("resolveSharedPlayback video providers", () => {
  it("skips video providers when sourceId is set", async () => {
    await resolveSharedPlayback(
      { user: { id: "u1" } } as never,
      {} as never,
      { kind: "movie", imdbId: "tt0137523" },
      { sourceId: "addon-1" }
    );
    expect(resolveVideoProvidersForCatalog).not.toHaveBeenCalled();
  });

  it("prepends video providers by default", async () => {
    const result = await resolveSharedPlayback(
      { user: { id: "u1" } } as never,
      {} as never,
      { kind: "movie", imdbId: "tt0137523" },
      {}
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(resolveVideoProvidersForCatalog).toHaveBeenCalled();
    }
  });
});