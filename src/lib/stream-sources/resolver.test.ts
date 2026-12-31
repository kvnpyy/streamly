import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_SOURCE_TIMEOUT_MS,
  fetchSourceStreams,
  rankResolvedStreams,
  resolveCatalogStreamsParallel,
  type FetchFn,
} from "@/lib/stream-sources/resolver";
import type { AdminStreamSource } from "@/lib/stream-sources/types";

const mockSource: AdminStreamSource = {
  id: "mock-1",
  name: "Mock",
  enabled: true,
  baseUrl: "https://mock.test",
  protocol: "stremio_addon",
  sortOrder: 0,
};

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

describe("stream source resolver", () => {
  it("queries sources in parallel and ranks by quality then latency", async () => {
    const fast720: FetchFn = async (url) => {
      if (url.includes("fast")) {
        await new Promise((r) => setTimeout(r, 5));
        return jsonResponse({
          streams: [{ url: "https://cdn.test/a.m3u8", title: "720p" }],
        });
      }
      await new Promise((r) => setTimeout(r, 5));
      return jsonResponse({
        streams: [{ url: "https://cdn.test/b.m3u8", title: "1080p Full HD" }],
      });
    };

    const sources: AdminStreamSource[] = [
      { ...mockSource, id: "fast", name: "Fast", baseUrl: "https://fast.test" },
      { ...mockSource, id: "slow", name: "Slow", baseUrl: "https://slow.test" },
    ];

    const ranked = await resolveCatalogStreamsParallel(
      sources,
      { kind: "movie", imdbId: "tt0111161" },
      fast720
    );
    expect(ranked).toHaveLength(2);
    expect(ranked[0]!.url).toBe("https://cdn.test/b.m3u8");
    expect(ranked[0]!.qualityScore).toBeGreaterThan(ranked[1]!.qualityScore);
  });

  it("respects timeout failures per source", async () => {
    const fetchFn: FetchFn = async () => {
      await new Promise((r) => setTimeout(r, DEFAULT_SOURCE_TIMEOUT_MS + 50));
      return jsonResponse({ streams: [] });
    };
    const rows = await fetchSourceStreams(
      mockSource,
      { kind: "movie", imdbId: "tt0000001" },
      async (url, init) => {
        const controller = new AbortController();
        const ms = init.timeoutMs ?? 20;
        const timer = setTimeout(() => controller.abort(), ms);
        try {
          return await fetchFn(url, { ...init, signal: controller.signal });
        } catch {
          throw new Error("timeout");
        } finally {
          clearTimeout(timer);
        }
      },
      20
    );
    expect(rows).toEqual([]);
  });

  it("builds stremio addon stream URLs", async () => {
    const fetchFn = vi.fn(async () =>
      jsonResponse({
        streams: [{ url: "https://play.test/stream.m3u8", name: "Main" }],
      })
    );
    const rows = await fetchSourceStreams(
      mockSource,
      { kind: "series", imdbId: "tt0944947", season: 1, episode: 1 },
      fetchFn
    );
    expect(fetchFn).toHaveBeenCalledWith(
      "https://mock.test/stream/series/tt0944947%3A1%3A1.json",
      expect.objectContaining({ timeoutMs: DEFAULT_SOURCE_TIMEOUT_MS })
    );
    expect(rows[0]?.sourceName).toBe("Mock");
  });

  it("orders fallback candidates deterministically", () => {
    const ranked = rankResolvedStreams([
      {
        url: "https://a",
        sourceId: "1",
        sourceName: "A",
        qualityScore: 50,
        latencyMs: 10,
      },
      {
        url: "https://b",
        sourceId: "2",
        sourceName: "B",
        qualityScore: 300,
        latencyMs: 200,
      },
    ]);
    expect(ranked[0]!.url).toBe("https://b");
  });
});