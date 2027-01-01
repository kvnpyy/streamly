import { describe, expect, it, vi } from "vitest";
import { resolveCatalogStreamPlayback } from "@/lib/stream-source-playback-client";

const base = {
  kind: "movie" as const,
  id: 101,
  title: "Movie",
  url: "/api/stream?playlist=1",
};

describe("mode-off Play from", () => {
  it("keeps the IPTV playlist for auto play when Sources mode is off", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const result = await resolveCatalogStreamPlayback(
      base,
      { kind: "movie", imdbId: "tt0137523" },
      {
        accessReady: true,
        canUseSources: true,
        sourcesMode: false,
        iptvFallbackEnabled: false,
        useAdminResolveApi: true,
        creds: null,
        pick: { type: "auto" },
      }
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source.url).toBe(base.url);
      expect(result.source.embedPlayback).toBe(false);
    }
    expect(fetchMock).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });

  it("opens the chosen embed when Play from picks a source with mode off", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          streams: [
            {
              url: "https://embed.example/embed/movie/550",
              sourceLabel: "Embed",
              embed: true,
            },
          ],
        }),
      }))
    );
    const result = await resolveCatalogStreamPlayback(
      base,
      { kind: "movie", imdbId: "tt0137523" },
      {
        accessReady: true,
        canUseSources: true,
        sourcesMode: false,
        iptvFallbackEnabled: false,
        useAdminResolveApi: true,
        creds: null,
        pick: { type: "source", sourceId: "embed" },
      }
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.source.embedPlayback).toBe(true);
      expect(result.source.url).toBe("https://embed.example/embed/movie/550");
    }
    vi.unstubAllGlobals();
  });
});
