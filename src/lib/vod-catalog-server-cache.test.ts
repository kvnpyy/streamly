import { afterEach, describe, expect, it, vi } from "vitest";
import {
  LIVE_CATALOG_MAX_CACHE_ENTRIES,
  getCatalogMemoryCache,
} from "@/lib/catalog-memory-cache";
import { catalogDiskKey } from "@/lib/xtream-catalog-disk-cache";
import type { VodCatalogBundle } from "@/lib/vod-catalog-bundle";

function vodBundle(tag: string, streamId: number): VodCatalogBundle {
  return {
    categories: [{ category_id: "1", category_name: `Cat ${tag}`, parent_id: 0 }],
    streams: [
      {
        num: 1,
        stream_id: streamId,
        name: `Movie ${tag}`,
        stream_type: "movie",
        category_id: "1",
        stream_icon: "",
        added: "1700000000",
      },
    ],
    countByCategoryId: { "1": 1 },
    idsByCategory: { "1": [streamId] },
  };
}

vi.mock("@/lib/xtream-server-vod-catalog", () => ({
  fetchVodCatalogOnServer: vi.fn(),
}));

vi.mock("@/lib/xtream-catalog-disk-cache", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/lib/xtream-catalog-disk-cache")
  >();
  return {
    ...actual,
    readCatalogDisk: vi.fn(async (key: string) => {
      const n = parseInt(key.slice(-2), 16) % 1000;
      return vodBundle(`k${n}`, 1000 + n);
    }),
    writeCatalogDisk: vi.fn(async () => {}),
  };
});

describe("vod catalog server cache trim on disk hit", () => {
  afterEach(() => {
    getCatalogMemoryCache().clear();
  });

  it("trims shared memory cache after disk-hit load", async () => {
    const { getCachedVodCatalogEntry } = await import(
      "@/lib/vod-catalog-server-cache"
    );
    const keys: string[] = [];
    for (let i = 0; i < LIVE_CATALOG_MAX_CACHE_ENTRIES + 2; i++) {
      const c = {
        server: `http://p${i}.example`,
        username: `u${i}`,
        password: "p",
      };
      keys.push(catalogDiskKey("vod", c));
      await getCachedVodCatalogEntry(c);
    }
    expect(getCatalogMemoryCache().size).toBeLessThanOrEqual(
      LIVE_CATALOG_MAX_CACHE_ENTRIES
    );
    expect(keys.some((k) => getCatalogMemoryCache().has(k))).toBe(true);
  });
});