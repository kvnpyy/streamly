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
        streams: makeStreams(u * 100_000, 22_000),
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
    expect(typeof mod.__vodCatalogMemoryBytesForTests).toBe("function");

    const baseline = heapUsedAfterGc();

    for (let u = 0; u < 10; u++) {
      await mod.getCachedVodCatalogEntry({
        server: `http://p-${u}.example`,
        username: `user-${u}`,
        password: "pass",
      });
    }

    expect(mod.__vodCatalogCacheSizeForTests()).toBeLessThanOrEqual(4);
    const memoryBytes = mod.__vodCatalogMemoryBytesForTests();
    expect(memoryBytes).toBeLessThanOrEqual(VOD_CATALOG_MAX_CACHE_BYTES * 1.05);

    const hotRetainedMb = mb(heapUsedAfterGc() - baseline);
    console.info(
      `[retained-heap] vod-catalog hotRetainedMb=${hotRetainedMb.toFixed(2)} memoryBytes=${(memoryBytes / (1024 * 1024)).toFixed(2)}`
    );
    expect(hotRetainedMb).toBeLessThan(112);

    mod.__clearVodCatalogMemoryForTests();
  });
});