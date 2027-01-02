import { afterEach, describe, expect, it, vi } from "vitest";
import { catalogDiskKey } from "@/lib/xtream-catalog-disk-cache";
import type { VodCatalogBundle } from "@/lib/vod-catalog-bundle";

function vodBundle(streamId: number): VodCatalogBundle {
  return {
    categories: [{ category_id: "1", category_name: "Cat", parent_id: 0 }],
    streams: [
      {
        num: 1,
        stream_id: streamId,
        name: `Movie ${streamId}`,
        stream_type: "movie",
        category_id: "1",
        stream_icon: "",
        added: "0",
      },
    ],
    countByCategoryId: { "1": 1 },
    idsByCategory: { "1": [streamId] },
  };
}

vi.mock("@/lib/xtream-server-vod-catalog", () => ({
  fetchVodCatalogOnServer: vi.fn(),
}));

let diskCall = 0;
vi.mock("@/lib/xtream-catalog-disk-cache", async (importOriginal) => {
  const actual = await importOriginal<
    typeof import("@/lib/xtream-catalog-disk-cache")
  >();
  return {
    ...actual,
    readCatalogDisk: vi.fn(async (key: string) => {
      diskCall += 1;
      const n = parseInt(key.slice(0, 8), 16) % 1000;
      return vodBundle(1000 + n);
    }),
    writeCatalogDisk: vi.fn(async () => {}),
  };
});

describe("vod catalog server cache disk-hit trim", () => {
  afterEach(() => {
    diskCall = 0;
    vi.resetModules();
  });

  it("trims vod cache after disk hits so size stays at main cap (4)", async () => {
    const { getCachedVodCatalogEntry, __vodCatalogCacheSizeForTests } =
      await import("@/lib/vod-catalog-server-cache");
    for (let i = 0; i < 8; i++) {
      await getCachedVodCatalogEntry({
        server: `http://p${i}.example`,
        username: `u${i}`,
        password: "p",
      });
    }
    expect(__vodCatalogCacheSizeForTests()).toBeLessThanOrEqual(4);
  });

  it("does not re-read disk for hot keys within TTL", async () => {
    const creds = {
      server: "http://hot.example",
      username: "hot",
      password: "p",
    };
    const { getCachedVodCatalogEntry } = await import(
      "@/lib/vod-catalog-server-cache"
    );
    const key = catalogDiskKey("vod", creds);
    await getCachedVodCatalogEntry(creds);
    const afterWarm = diskCall;
    await getCachedVodCatalogEntry(creds);
    expect(diskCall).toBe(afterWarm);
    expect(key.length).toBeGreaterThan(8);
  });
});