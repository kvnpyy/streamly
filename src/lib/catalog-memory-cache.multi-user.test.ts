import { afterEach, describe, expect, it, vi } from "vitest";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { getCatalogMemoryCache } from "@/lib/catalog-memory-cache";
import { catalogDiskKey, liveCatalogDiskKey } from "@/lib/xtream-catalog-disk-cache";
import type { LiveCatalogBundle } from "@/lib/xtream";
import type { SeriesCatalogBundle, VodCatalogBundle } from "@/lib/vod-catalog-bundle";

function xtreamCreds(tag: string): IptvPlaylistCredentials {
  return {
    kind: "xtream",
    server: `http://${tag}.provider.example`,
    username: `user_${tag}`,
    password: "pass",
  };
}

function liveBundle(tag: string): LiveCatalogBundle {
  return {
    categories: [{ category_id: "1", category_name: `Live ${tag}`, parent_id: 0 }],
    streams: [
      {
        num: 1,
        stream_id: 1,
        name: `Ch ${tag}`,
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

function vodBundle(tag: string): VodCatalogBundle {
  return {
    categories: [{ category_id: "1", category_name: `Vod ${tag}`, parent_id: 0 }],
    streams: [
      {
        num: 1,
        stream_id: 10,
        name: `Film ${tag}`,
        stream_type: "movie",
        category_id: "1",
        stream_icon: "",
        added: "0",
      },
    ],
    countByCategoryId: { "1": 1 },
    idsByCategory: { "1": [10] },
  };
}

function seriesBundle(tag: string): SeriesCatalogBundle {
  return {
    categories: [{ category_id: "1", category_name: `Series ${tag}`, parent_id: 0 }],
    streams: [
      {
        num: 1,
        series_id: 20,
        name: `Show ${tag}`,
        cover: "",
        category_id: "1",
      },
    ],
    countByCategoryId: { "1": 1 },
    idsByCategory: { "1": [20] },
  };
}

const diskReads: string[] = [];

vi.mock("@/lib/iptv-playlist-server", () => ({
  fetchLiveCatalogForPlaylist: vi.fn(),
}));

vi.mock("@/lib/live-catalog-fetch-inflight", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/lib/live-catalog-fetch-inflight")
  >();
  return {
    ...actual,
    fetchLiveCatalogForPlaylistDeduped: vi.fn(),
    cancelLiveCatalogInflightBuild: vi.fn(),
  };
});

vi.mock("@/lib/xtream-server-vod-catalog", () => ({
  fetchVodCatalogOnServer: vi.fn(),
}));
vi.mock("@/lib/xtream-server-series-catalog", () => ({
  fetchSeriesCatalogOnServer: vi.fn(),
}));

vi.mock("@/lib/xtream-catalog-disk-cache", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/lib/xtream-catalog-disk-cache")
  >();
  return {
    ...actual,
    readLiveCatalogDisk: vi.fn(async (key: string) => {
      diskReads.push(`live:${key}`);
      if (key === liveCatalogDiskKey(xtreamCreds("a"))) return liveBundle("a");
      if (key === liveCatalogDiskKey(xtreamCreds("b"))) return liveBundle("b");
      if (key === liveCatalogDiskKey(xtreamCreds("c"))) return liveBundle("c");
      if (key === liveCatalogDiskKey(xtreamCreds("d"))) return liveBundle("d");
      return null;
    }),
    readCatalogDisk: vi.fn(async (key: string) => {
      diskReads.push(`cat:${key}`);
      if (key === catalogDiskKey("vod", xtreamCreds("a")))
        return vodBundle("a");
      if (key === catalogDiskKey("vod", xtreamCreds("b")))
        return vodBundle("b");
      if (key === catalogDiskKey("vod", xtreamCreds("c")))
        return vodBundle("c");
      if (key === catalogDiskKey("vod", xtreamCreds("d")))
        return vodBundle("d");
      if (key === catalogDiskKey("series", xtreamCreds("a")))
        return seriesBundle("a");
      if (key === catalogDiskKey("series", xtreamCreds("b")))
        return seriesBundle("b");
      if (key === catalogDiskKey("series", xtreamCreds("c")))
        return seriesBundle("c");
      if (key === catalogDiskKey("series", xtreamCreds("d")))
        return seriesBundle("d");
      return null;
    }),
    writeLiveCatalogDisk: vi.fn(async () => {}),
    writeCatalogDisk: vi.fn(async () => {}),
    deleteLiveCatalogDiskFiles: vi.fn(async () => {}),
  };
});

async function warmUser(tag: string) {
  const creds = xtreamCreds(tag);
  const { getCachedLiveCatalogEntry, evictLiveCatalogMemoryCache } = await import(
    "@/lib/live-catalog-server-cache"
  );
  const { getCachedVodCatalogEntry, getCachedSeriesCatalogEntry } = await import(
    "@/lib/vod-catalog-server-cache"
  );
  await getCachedLiveCatalogEntry(creds);
  await getCachedVodCatalogEntry(creds);
  await getCachedSeriesCatalogEntry(creds);
  return { creds, evictLiveCatalogMemoryCache };
}

describe("shared catalog memory cache (multi-user live+vod+series)", () => {
  afterEach(() => {
    diskReads.length = 0;
    getCatalogMemoryCache().clear();
  });

  async function alternating(tags: string[], rounds: number) {
    const { getCachedLiveCatalogEntry } = await import(
      "@/lib/live-catalog-server-cache"
    );
    const { getCachedVodCatalogEntry, getCachedSeriesCatalogEntry } =
      await import("@/lib/vod-catalog-server-cache");
    for (let r = 0; r < rounds; r++) {
      for (const tag of tags) {
        const creds = xtreamCreds(tag);
        await getCachedLiveCatalogEntry(creds);
        await getCachedVodCatalogEntry(creds);
        await getCachedSeriesCatalogEntry(creds);
      }
    }
  }

  it("2 users: warm then alternate with no extra disk reads within TTL", async () => {
    await warmUser("a");
    await warmUser("b");
    diskReads.length = 0;
    await alternating(["a", "b"], 4);
    expect(diskReads).toEqual([]);
    expect(getCatalogMemoryCache().size).toBe(6);
  });

  it("4 users: warm then alternate with no extra disk reads within TTL", async () => {
    await warmUser("a");
    await warmUser("b");
    await warmUser("c");
    await warmUser("d");
    diskReads.length = 0;
    await alternating(["a", "b", "c", "d"], 3);
    expect(diskReads).toEqual([]);
    expect(getCatalogMemoryCache().size).toBe(12);
  });
});