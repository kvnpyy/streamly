import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { attachColumnStoreViews, packM3uColumnStore } from "@/lib/m3u-column-binary";
import type { LiveCatalogCacheEntry } from "@/lib/live-catalog-server-cache";

vi.mock("server-only", () => ({}));

function m3uEntry(): LiveCatalogCacheEntry {
  const store = packM3uColumnStore({
    names: new Uint8Array(4000),
    paths: new Uint8Array(4000),
    nameOff: Uint32Array.from([0, 4000]),
    pathOff: Uint32Array.from([0, 4000]),
    cat: Uint16Array.from([0]),
    icon: Uint16Array.from([0]),
  });
  const columns = attachColumnStoreViews({
    v: 2,
    m3uStreamUrlPrefix: "http://cdn/",
    categories: [{ category_id: "1", category_name: "G", parent_id: 0 }],
    countByCategoryId: { "1": 99_999 },
    icons: [""],
    tvgIds: [""],
    tvgCountries: [""],
    store,
  });
  return {
    bundle: { categories: columns.categories, streams: [], countByCategoryId: { "1": 99_999 } },
    index: { "1": Array.from({ length: 99_999 }, (_, i) => i + 1) },
    streamById: null,
    m3uColumns: columns,
    at: Date.now(),
  };
}

vi.mock("@/lib/live-catalog-server-cache", () => ({
  getCachedLiveCatalogEntry: async () => m3uEntry(),
}));

describe("GET /api/live/catalog M3U JSON payload", () => {
  it("does not serialize column store or stream id index", async () => {
    const { GET } = await import("@/app/api/live/catalog/route");
    const req = new NextRequest("http://test/api/live/catalog", {
      headers: {
        "x-iptv-kind": "plain-m3u",
        "x-iptv-playlist-url": "http://playlist/big.m3u",
      },
    });
    const res = await GET(req);
    expect(res.status).toBe(200);
    const text = await res.text();
    expect(text.length).toBeLessThan(64 * 1024);
    expect(text).not.toContain("m3uColumns");
    expect(text).not.toContain("streamIdsByCategory");
    const parsed = JSON.parse(text) as { streams: unknown[] };
    expect(parsed.streams).toEqual([]);
  });
});