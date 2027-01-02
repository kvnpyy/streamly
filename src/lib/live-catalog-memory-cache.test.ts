import { afterEach, describe, expect, it, vi } from "vitest";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import {
  liveCatalogDiskKey,
  type LiveCatalogBundle,
} from "@/lib/xtream-catalog-disk-cache";
import {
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

  it("setLiveCatalogMemoryCacheEntry retains multiple entries under budget", () => {
    const fake = new Map();
    const mk = (id: string, at: number) => ({
      bundle: xtreamDiskBundle(id),
      index: { "1": [1] },
      streamById: null,
      m3uColumns: null,
      at,
    });
    setLiveCatalogMemoryCacheEntry(fake as never, "k-a", mk("a", 10));
    setLiveCatalogMemoryCacheEntry(fake as never, "k-b", mk("b", 20));
    expect(fake.has("k-a")).toBe(true);
    expect(fake.has("k-b")).toBe(true);
  });
});