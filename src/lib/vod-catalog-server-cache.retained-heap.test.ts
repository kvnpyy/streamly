import { afterEach, describe, expect, it, vi } from "vitest";
import type { VodStream } from "@/lib/xtream-types";
import { heapUsedAfterGc, mb } from "@/lib/gc-heap-test-utils";
const VOD_CATALOG_MAX_CACHE_BYTES = 128 * 1024 * 1024;

function makeStreams(base: number, n: number): VodStream[] {
  return Array.from({ length: n }, (_, i) => ({
    num: i + 1,
    stream_id: base + i,
    name: `Feature ${base}-${i} · 1080p`,
    stream_type: "movie",
    category_id: String((i % 120) + 1),
    stream_icon: `http://cdn.example/p/${i}.jpg`,
    added: "1700000000",
    rating: "7.0",
    rating_5based: 3.5,
    container_extension: "mkv",
    direct_source: `http://cdn.example/vod/${base}/${i}/movie.mkv`,
  }));
}

vi.mock("@/lib/xtream-catalog-disk-cache", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/xtream-catalog-disk-cache")>();
  return {
    ...actual,
    readCatalogDisk: vi.fn(async (key: string) => {
      const m = key.match(/user-(\d+)/);
      const u = m ? Number(m[1]) : 0;
      return {
        categories: [],
        streams: makeStreams(u * 100_000, 18_000),
      };
    }),
    writeCatalogDisk: vi.fn(async () => {}),
  };
});

vi.mock("@/lib/xtream-server-vod-catalog", () => ({
  fetchVodCatalogOnServer: vi.fn(async () => {
    throw new Error("network");
  }),
}));

describe("vod catalog server cache retained heap", () => {
  afterEach(async () => {
    const mod = await import("@/lib/vod-catalog-server-cache");
    mod.__clearVodCatalogMemoryForTests?.();
    vi.resetModules();
  });

  it("evicts over-budget VOD catalog entries instead of retaining every login", async () => {
    const mod = await import("@/lib/vod-catalog-server-cache");
    const baseline = heapUsedAfterGc();

    for (let u = 0; u < 8; u++) {
      await mod.getCachedVodCatalogEntry({
        server: `http://p-${u}.example`,
        username: `user-${u}`,
        password: "pass",
      });
    }

    expect(mod.__vodCatalogCacheSizeForTests()).toBeLessThanOrEqual(4);
    const memoryBytes = mod.__vodCatalogMemoryBytesForTests?.();
    if (memoryBytes != null) {
      expect(memoryBytes).toBeLessThanOrEqual(VOD_CATALOG_MAX_CACHE_BYTES * 1.05);
    }

    mod.__clearVodCatalogMemoryForTests?.();
    const retainedMb = mb(heapUsedAfterGc() - baseline);
    console.info(`[retained-heap] vod-catalog retainedMb=${retainedMb.toFixed(2)}`);
    expect(retainedMb).toBeLessThan(64);
  });
});