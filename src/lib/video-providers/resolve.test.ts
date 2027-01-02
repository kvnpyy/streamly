import { describe, expect, it } from "vitest";
import { resolveVideoProvidersSync } from "@/lib/video-providers/resolve";
import type { VideoProviderRow } from "@/lib/video-providers/types";

function makeProviders(n: number): VideoProviderRow[] {
  const now = new Date();
  return Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    providerName: `Provider ${i}`,
    kind: "hls" as const,
    baseUrlTemplate: `https://media.example.internal/hls/{media_id}/p${i}.m3u8`,
    tvUrlTemplate: `https://media.example.internal/hls/{media_id}/s{season}/e{episode}/p${i}.m3u8`,
    priorityWeight: 1000 - i,
    isActive: true,
    healthCheckMediaId: "550",
    lastStatus: i % 5 === 0 ? ("down" as const) : ("up" as const),
    lastLatencyMs: 10 + i,
    lastCheckedAt: now,
    uptimeRing: "",
    uptimeSuccessCount: 0,
    uptimeWindowCount: 0,
    consecutiveFailures: 0,
    embedSandbox: true,
    createdAt: now,
    updatedAt: now,
  }));
}

describe("resolveVideoProvidersSync", () => {
  it("returns urls in ranked order", () => {
    const out = resolveVideoProvidersSync(
      makeProviders(3),
      { kind: "movie", imdbId: "tt0137523" },
      { tmdbId: "550" }
    );
    expect(out).toHaveLength(3);
    expect(out[0]!.providerId).not.toBe("p0");
    expect(out[out.length - 1]!.providerId).toBe("p0");
  });

  it("stays under 5ms p99-style budget for 20 providers", () => {
    const providers = makeProviders(20);
    const samples: number[] = [];
    for (let i = 0; i < 200; i++) {
      const t0 = performance.now();
      resolveVideoProvidersSync(
        providers,
        { kind: "series", imdbId: "tt0137523", season: 1, episode: 2 },
        { tmdbId: "550" }
      );
      samples.push(performance.now() - t0);
    }
    samples.sort((a, b) => a - b);
    const p99 = samples[Math.floor(samples.length * 0.99)]!;
    expect(p99).toBeLessThan(5);
  });
});