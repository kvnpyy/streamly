import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import type { LiveStream } from "@/lib/xtream-types";

vi.mock("server-only", () => ({}));

const CATEGORIES = [
  { category_id: "10", category_name: "US News", parent_id: 0 },
  { category_id: "20", category_name: "US Sports", parent_id: 0 },
  { category_id: "30", category_name: "US Movies", parent_id: 0 },
];

function ch(id: number, name: string, catId: string): LiveStream {
  return { stream_id: id, name, category_id: catId, stream_icon: "" } as LiveStream;
}
const STREAMS = [
  ch(1, "News One", "10"),
  ch(2, "News Two", "10"),
  ch(3, "Sports One", "20"),
  ch(4, "Sports Two", "20"),
  ch(5, "Movie One", "30"),
  ch(6, "Movie Two", "30"),
];

function entry() {
  const index: Record<string, number[]> = {};
  const streamById = new Map<number, LiveStream>();
  for (const s of STREAMS) {
    streamById.set(s.stream_id, s);
    (index[String(s.category_id)] ??= []).push(s.stream_id);
  }
  return {
    bundle: {
      categories: CATEGORIES,
      streams: STREAMS,
      countByCategoryId: { "10": 2, "20": 2, "30": 2 },
      streamIdsByCategory: index,
    },
    index,
    streamById,
    m3uColumns: null,
    at: Date.now(),
  };
}

vi.mock("@/lib/live-catalog-server-cache", async (importOriginal) => {
  const actual =
    await importOriginal<typeof import("@/lib/live-catalog-server-cache")>();
  return {
    ...actual,
    getCachedLiveCatalogEntry: async () => entry(),
    catalogStreamLookup: (e: ReturnType<typeof entry>) => e.streamById,
    liveCatalogBundleView: (e: ReturnType<typeof entry>) => ({
      ...e.bundle,
      streamIdsByCategory: e.index,
    }),
  };
});

const HEADERS = {
  "x-iptv-server": "https://example.com",
  "x-iptv-username": "u",
  "x-iptv-password": "p",
};

function req(path: string, params: Record<string, string>) {
  const url = new URL("http://localhost" + path);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
  return new NextRequest(url, { headers: HEADERS });
}

beforeEach(() => {
  vi.resetModules();
});

describe("shelf browse honours category visibility", () => {
  it("lists only the picked categories", async () => {
    const { GET } = await import("@/app/api/live/catalog/shelf-categories/route");
    const all = await (await GET(req("/x", { offset: "0", limit: "32" }))).json();
    expect(all.categories.map((c: { category_id: string }) => c.category_id)).toEqual(
      expect.arrayContaining(["10", "20", "30"])
    );
    const some = await (
      await GET(req("/x", { offset: "0", limit: "32", vis: "10,30" }))
    ).json();
    expect(
      some.categories.map((c: { category_id: string }) => c.category_id).sort()
    ).toEqual(["10", "30"]);
  });

  it("builds shelves only for the picked categories and pages over them", async () => {
    const { GET } = await import("@/app/api/live/catalog/shelf-batch/route");
    const res = await (
      await GET(req("/x", { offset: "0", count: "8", limit: "6", vis: "20" }))
    ).json();
    expect(res.shelves.map((s: { id: string }) => s.id)).toEqual(["20"]);
    expect(res.totalCategories).toBe(1);
    expect(res.hasMore).toBe(false);
  });
});

describe("All channels honours category visibility", () => {
  it("returns only channels from picked categories", async () => {
    const { GET } = await import("@/app/api/live/catalog/channels/route");
    const res = await (
      await GET(req("/x", { categoryId: "all", limit: "50", vis: "10,20" }))
    ).json();
    expect(res.streams.map((s: LiveStream) => s.stream_id).sort()).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it("does not let hidden categories use up the cap", async () => {
    const { GET } = await import("@/app/api/live/catalog/channels/route");
    const res = await (
      await GET(req("/x", { categoryId: "all", limit: "2", vis: "30" }))
    ).json();
    expect(res.streams.map((s: LiveStream) => s.stream_id)).toEqual([5, 6]);
  });

  it("still returns everything with no picks, and a single category as asked", async () => {
    const { GET } = await import("@/app/api/live/catalog/channels/route");
    const all = await (await GET(req("/x", { categoryId: "all", limit: "50" }))).json();
    expect(all.streams).toHaveLength(6);
    const one = await (
      await GET(req("/x", { categoryId: "30", limit: "50", vis: "10" }))
    ).json();
    expect(one.streams.map((s: LiveStream) => s.stream_id)).toEqual([5, 6]);
  });

  it("returns only picked categories for a regional All sample", async () => {
    const { GET } = await import("@/app/api/live/catalog/channels/route");
    const res = await (
      await GET(
        req("/x", { categoryId: "all", limit: "50", region: "USA", vis: "20" })
      )
    ).json();
    const cats = new Set(res.streams.map((s: LiveStream) => s.category_id));
    expect([...cats].every((c) => c === "20")).toBe(true);
  });
});

describe("Live search honours category visibility", () => {
  it("searches only the picked categories", async () => {
    const { GET } = await import("@/app/api/live/catalog/search/route");
    const res = await (
      await GET(req("/x", { q: "one", categoryId: "all", vis: "10,30" }))
    ).json();
    expect(res.matches.map((s: LiveStream) => s.stream_id).sort()).toEqual([1, 5]);
    expect(res.totalInScope).toBe(4);
    const full = await (
      await GET(req("/x", { q: "one", categoryId: "all" }))
    ).json();
    expect(full.matches).toHaveLength(3);
  });
});
