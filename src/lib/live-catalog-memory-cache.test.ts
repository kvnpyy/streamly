import { afterEach, describe, expect, it, vi } from "vitest";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import {
  liveCatalogDiskKey,
  type LiveCatalogBundle,
} from "@/lib/xtream-catalog-disk-cache";
import * as liveCatalogMemoryCache from "@/lib/live-catalog-memory-cache";
import {
  estimateXtreamCatalogCacheBytes,
  LIVE_CATALOG_MAX_CACHE_BYTES,
  LIVE_CATALOG_MAX_CACHE_ENTRIES,
  liveCatalogCacheEntryBytes,
  setLiveCatalogMemoryCacheEntry,
  singleEntryEvictionPolicyWouldDropOthers,
} from "@/lib/live-catalog-memory-cache";

const credA: IptvPlaylistCredentials = {
  kind: "xtream",
  server: "http://provider-a.example",
  username: "user_a",
  password: "pass_a",
};

const credB: IptvPlaylistCredentials = {
  kind: "xtream",
  server: "http://provider-b.example",
  username: "user_b",
  password: "pass_b",
};

function xtreamDiskBundle(tag: string): LiveCatalogBundle {
  return {
    categories: [{ category_id: "1", category_name: `Cat ${tag}`, parent_id: 0 }],
    streams: [
      {
        num: 1,
        stream_id: 1,
        name: `Channel ${tag}`,
        stream_type: "live",
        category_id: "1",
        stream_icon: "",
        added: "0",
        tv_archive: 0,
        direct_source: `http://cdn/${tag}/1.m3u8`,
      },
    ],
    countByCategoryId: { "1": 1 },
    streamIdsByCategory: { "1": [1] },
  };
}

vi.mock("@/lib/iptv-playlist-server", () => ({
  fetchLiveCatalogForPlaylist: vi.fn(),
}));

const diskReads: string[] = [];

vi.mock("@/lib/xtream-catalog-disk-cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/xtream-catalog-disk-cache")>();
  return {
    ...actual,
    readLiveCatalogDisk: vi.fn(async (key: string) => {
      diskReads.push(key);
      if (key === liveCatalogDiskKey(credA)) return xtreamDiskBundle("A");
      if (key === liveCatalogDiskKey(credB)) return xtreamDiskBundle("B");
      return null;
    }),
    writeLiveCatalogDisk: vi.fn(async () => {}),
    deleteLiveCatalogDiskFiles: vi.fn(async () => {}),
  };
});

describe("live catalog memory cache (multi-user)", () => {
  afterEach(async () => {
    diskReads.length = 0;
    const { evictLiveCatalogMemoryCache } = await import(
      "@/lib/live-catalog-server-cache"
    );
    evictLiveCatalogMemoryCache(credA);
    evictLiveCatalogMemoryCache(credB);
  });

  it("documents the 449062d single-entry policy regression", () => {
    const fakeCache = new Map<string, { at: number }>();
    fakeCache.set("alpha", { at: 1 });
    fakeCache.set("beta", { at: 2 });
    expect(singleEntryEvictionPolicyWouldDropOthers(fakeCache as never, "beta")).toBe(
      true
    );
    for (const k of fakeCache.keys()) {
      if (k !== "beta") fakeCache.delete(k);
    }
    expect(fakeCache.has("alpha")).toBe(false);
  });

  it("keeps two provider catalogs hot without extra disk reads when alternating", async () => {
    const { getCachedLiveCatalogEntry } = await import(
      "@/lib/live-catalog-server-cache"
    );
    const keyA = liveCatalogDiskKey(credA);
    const keyB = liveCatalogDiskKey(credB);

    await getCachedLiveCatalogEntry(credA);
    await getCachedLiveCatalogEntry(credB);
    expect(diskReads).toEqual([keyA, keyB]);

    diskReads.length = 0;
    for (let i = 0; i < 6; i++) {
      const cred = i % 2 === 0 ? credA : credB;
      await getCachedLiveCatalogEntry(cred);
    }
    expect(diskReads).toEqual([]);
  });

  it("uses main-aligned cache limits", () => {
    expect(LIVE_CATALOG_MAX_CACHE_ENTRIES).toBe(12);
    expect(LIVE_CATALOG_MAX_CACHE_BYTES).toBe(128 * 1024 * 1024);
  });

  it("estimates a 30k-stream Xtream catalog below the byte budget", () => {
    const streams = Array.from({ length: 30_000 }, (_, i) => ({
      num: i + 1,
      stream_id: i + 1,
      name: `Live channel ${i} · region`,
      stream_type: "live" as const,
      category_id: String((i % 120) + 1),
      stream_icon: "http://cdn.example/icons/ch.png",
      added: "1700000000",
      tv_archive: 0 as const,
      direct_source: `http://cdn.example/live/${i}/index.m3u8`,
    }));
    const categories = Array.from({ length: 120 }, (_, i) => ({
      category_id: String(i + 1),
      category_name: `Category ${i}`,
      parent_id: 0,
    }));
    const streamIdsByCategory: Record<string, number[]> = {};
    for (const s of streams) {
      const bucket = streamIdsByCategory[s.category_id] ?? [];
      bucket.push(s.stream_id);
      streamIdsByCategory[s.category_id] = bucket;
    }
    const estimate = estimateXtreamCatalogCacheBytes({
      categories,
      streams,
      streamIdsByCategory,
      countByCategoryId: Object.fromEntries(
        Object.entries(streamIdsByCategory).map(([k, v]) => [k, v.length])
      ),
    });
    expect(estimate).toBeLessThan(LIVE_CATALOG_MAX_CACHE_BYTES);
    expect(estimate).toBeGreaterThan(8 * 1024 * 1024);
  });

  it("retains a lone entry even when it exceeds the byte budget (no self-thrash)", () => {
    const fake = new Map();
    const entry = {
      bundle: xtreamDiskBundle("solo"),
      index: { "1": [1] } as Record<string, number[]>,
      streamById: null,
      m3uColumns: null,
      xtreamLiveColumns: null,
      at: 0,
    };
    const overBudget = LIVE_CATALOG_MAX_CACHE_BYTES + 64 * 1024 * 1024;
    const bytesSpy = vi
      .spyOn(liveCatalogMemoryCache, "liveCatalogCacheEntryBytes")
      .mockReturnValue(overBudget);
    try {
      setLiveCatalogMemoryCacheEntry(fake as never, "solo", entry);
      expect(fake.has("solo")).toBe(true);
      expect(fake.size).toBe(1);
      expect(liveCatalogCacheEntryBytes(entry)).toBeGreaterThan(
        LIVE_CATALOG_MAX_CACHE_BYTES
      );
    } finally {
      bytesSpy.mockRestore();
    }
  });

  it("setLiveCatalogMemoryCacheEntry retains multiple entries under budget", () => {
    const fake = new Map();
    const mk = (id: string, at: number) => ({
      bundle: xtreamDiskBundle(id),
      index: { "1": [1] } as Record<string, number[]>,
      streamById: null,
      m3uColumns: null,
      xtreamLiveColumns: null,
      at,
    });
    setLiveCatalogMemoryCacheEntry(fake as never, "k-a", mk("a", 10));
    setLiveCatalogMemoryCacheEntry(fake as never, "k-b", mk("b", 20));
    expect(fake.has("k-a")).toBe(true);
    expect(fake.has("k-b")).toBe(true);
  });
});