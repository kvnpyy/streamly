import { afterEach, describe, expect, it, vi } from "vitest";
import { heapUsedAfterGc, mb } from "@/lib/gc-heap-test-utils";
import {
  clearXtreamUpstreamCache,
  getXtreamUpstreamCached,
  setXtreamUpstreamCached,
  xtreamUpstreamCacheBytesForTests,
  xtreamUpstreamCacheKey,
  XTREAM_UPSTREAM_MAX_CACHE_BYTES,
} from "@/lib/xtream-upstream-cache";

const creds = {
  server: "https://panel.example.com",
  username: "user",
  password: "pass",
};

describe("xtream upstream cache retained heap", () => {
  afterEach(() => {
    clearXtreamUpstreamCache();
    vi.resetModules();
  });

  it("does not retain large catalog JSON bodies after clear and gc", () => {
    const baseline = heapUsedAfterGc();
    const body = "x".repeat(8 * 1024 * 1024);

    for (let i = 0; i < 40; i++) {
      const key = xtreamUpstreamCacheKey(
        {
          server: `https://p-${i}.example`,
          username: `u${i}`,
          password: "p",
        },
        { action: "get_vod_streams" }
      );
      setXtreamUpstreamCached(key, body, "get_vod_streams", 1_000);
    }

    expect(getXtreamUpstreamCached(xtreamUpstreamCacheKey(creds, { action: "get_vod_streams" }), 1_500)).toBeNull();
    expect(xtreamUpstreamCacheBytesForTests()).toBe(0);

    clearXtreamUpstreamCache();
    const retainedMb = mb(heapUsedAfterGc() - baseline);
    console.info(`[retained-heap] xtream-upstream retainedMb=${retainedMb.toFixed(2)}`);
    expect(retainedMb).toBeLessThan(48);
  });

  it("keeps EPG responses within the byte budget", () => {
    clearXtreamUpstreamCache();
    const epgBody = JSON.stringify({
      epg_listings: Array.from({ length: 400 }, (_, i) => ({
        id: i,
        title: `Show ${i}`,
      })),
    });
    for (let i = 0; i < 200; i++) {
      const key = xtreamUpstreamCacheKey(
        { server: `https://epg-${i}.example`, username: "u", password: "p" },
        { action: "get_short_epg", stream_id: String(i) }
      );
      setXtreamUpstreamCached(key, epgBody, "get_short_epg", 1_000);
    }
    expect(xtreamUpstreamCacheBytesForTests()).toBeLessThanOrEqual(
      XTREAM_UPSTREAM_MAX_CACHE_BYTES + 64 * 1024
    );
  });
});