import { describe, expect, it, vi } from "vitest";

describe("xtream upstream cache singleton", () => {
  it("shares one store across module loads", async () => {
    vi.resetModules();
    const a = await import("@/lib/xtream-upstream-cache");
    const b = await import("@/lib/xtream-upstream-cache");
    expect(a.xtreamUpstreamCacheInstanceId()).toBe(
      b.xtreamUpstreamCacheInstanceId()
    );
    const key = a.xtreamUpstreamCacheKey(
      { server: "http://x.example", username: "u", password: "p" },
      { action: "get_short_epg", stream_id: "1" }
    );
    a.setXtreamUpstreamCached(key, '{"epg":[]}', "get_short_epg", 1_000);
    expect(b.getXtreamUpstreamCached(key, 1_500)).toBe('{"epg":[]}');
  });

  it("caches small catalog responses in heap only (no upstream-bodies spill)", async () => {
    vi.resetModules();
    const mod = await import("@/lib/xtream-upstream-cache");
    const key = mod.xtreamUpstreamCacheKey(
      { server: "http://y.example", username: "u", password: "p" },
      { action: "get_vod_streams" }
    );
    const body = '{"streams":[{"stream_id":1,"name":"x"}]}';
    mod.setXtreamUpstreamCached(key, body, "get_vod_streams", 1_000);
    const hit = mod.getXtreamUpstreamCached(key, 1_500);
    expect(hit).toBe(body);
    expect(mod.upstreamBodyDiskFileCountForTests()).toBe(0);
  });
});