import { describe, expect, it } from "vitest";
import { attachColumnStoreViews, packM3uColumnStore } from "@/lib/m3u-column-binary";
import { liveCatalogClientJsonBody } from "@/lib/live-catalog-api-payload";
import type { LiveCatalogCacheEntry } from "@/lib/live-catalog-server-cache";

describe("liveCatalogClientJsonBody", () => {
  it("never includes m3uColumns or full streamIdsByCategory in JSON", () => {
    const store = packM3uColumnStore({
      names: new Uint8Array([0x41]),
      paths: new Uint8Array([0x42]),
      nameOff: Uint32Array.from([0, 1]),
      pathOff: Uint32Array.from([0, 1]),
      cat: Uint16Array.from([0]),
      icon: Uint16Array.from([0]),
    });
    const columns = attachColumnStoreViews({
      v: 2,
      m3uStreamUrlPrefix: "http://x/",
      categories: [
        { category_id: "1", category_name: "News", parent_id: 0 },
      ],
      countByCategoryId: { "1": 1 },
      icons: [""],
      tvgIds: [""],
      tvgCountries: [""],
      store,
    });
    const entry: LiveCatalogCacheEntry = {
      bundle: {
        categories: columns.categories,
        streams: [],
        countByCategoryId: { "1": 1 },
      },
      index: { "1": [1] },
      streamById: null,
      m3uColumns: columns,
      at: Date.now(),
    };
    const body = liveCatalogClientJsonBody(entry);
    const json = JSON.stringify(body);
    expect(json.length).toBeLessThan(4096);
    expect(body.streams).toEqual([]);
    expect(body.countByCategoryId).toEqual({ "1": 1 });
    expect("m3uColumns" in body).toBe(false);
    expect("streamIdsByCategory" in body).toBe(false);
    expect(json).not.toMatch(/store/);
  });
});