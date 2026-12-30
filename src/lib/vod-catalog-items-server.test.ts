import { describe, expect, it } from "vitest";
import { toSlimVodCatalog } from "@/lib/slim-vod-catalog";
import {
  listSeriesItemsFromBundle,
  listVodItemsFromBundle,
} from "@/lib/vod-catalog-items-server";
import {
  seriesItemByIdMap,
  vodStreamByIdMap,
} from "@/lib/vod-catalog-stream-map";
import type { SeriesItem, VodStream } from "@/lib/xtream-types";
import type { SeriesCatalogBundle, VodCatalogBundle } from "@/lib/vod-catalog-bundle";

const vodStreams: VodStream[] = [
  {
    num: 1,
    stream_id: 1,
    name: "Alpha Movie",
    stream_type: "movie",
    category_id: "10",
    stream_icon: "",
    rating: "8.5",
    added: "",
  },
  {
    num: 2,
    stream_id: 2,
    name: "Beta Film",
    stream_type: "movie",
    category_id: "10",
    stream_icon: "",
    rating: "6.0",
    added: "",
  },
  {
    num: 3,
    stream_id: 3,
    name: "Gamma",
    stream_type: "movie",
    category_id: "20",
    stream_icon: "",
    rating: "9.0",
    added: "",
  },
  {
    num: 4,
    stream_id: 4,
    name: "EN - English Title",
    stream_type: "movie",
    category_id: "10",
    stream_icon: "",
    rating: "7.0",
    added: "",
  },
  {
    num: 5,
    stream_id: 5,
    name: "FR - French Title",
    stream_type: "movie",
    category_id: "10",
    stream_icon: "",
    rating: "7.5",
    added: "",
  },
];

const vodBundle: VodCatalogBundle = {
  categories: [
    { category_id: "10", category_name: "Action", parent_id: 0 },
    { category_id: "20", category_name: "Drama", parent_id: 0 },
  ],
  streams: vodStreams,
  countByCategoryId: { "10": 4, "20": 1 },
  idsByCategory: { "10": [1, 2, 4, 5], "20": [3] },
};

describe("toSlimVodCatalog", () => {
  it("strips streams and keeps counts", () => {
    const slim = toSlimVodCatalog(vodBundle);
    expect(slim.categories).toHaveLength(2);
    expect(slim.countByCategoryId).toEqual({ "10": 4, "20": 1 });
    expect(slim.languages).toEqual(["EN", "FR"]);
    expect("streams" in slim).toBe(false);
  });
});

describe("listVodItemsFromBundle", () => {
  const byId = vodStreamByIdMap(vodStreams);

  it("pages by category", () => {
    const page = listVodItemsFromBundle(vodBundle, byId, {
      categoryId: "10",
      offset: 0,
      limit: 10,
    });
    expect(page.total).toBe(4);
    expect(page.items.map((m) => m.stream_id)).toEqual([1, 2, 4, 5]);
  });

  it("filters by language server-side", () => {
    const page = listVodItemsFromBundle(vodBundle, byId, {
      categoryId: "all",
      lang: "EN",
      limit: 10,
    });
    expect(page.total).toBe(1);
    expect(page.items[0]?.name).toBe("EN - English Title");
  });

  it("keeps plain titles when the category is tagged [EN] at the end", () => {
    const streams: VodStream[] = [
      {
        num: 1,
        stream_id: 1,
        name: "Inception (2010)",
        stream_type: "movie",
        category_id: "10",
        stream_icon: "",
        added: "",
      },
      {
        num: 2,
        stream_id: 2,
        name: "The Dark Knight (2008)",
        stream_type: "movie",
        category_id: "10",
        stream_icon: "",
        added: "",
      },
      {
        num: 3,
        stream_id: 3,
        name: "Amélie (2001)",
        stream_type: "movie",
        category_id: "20",
        stream_icon: "",
        added: "",
      },
    ];
    const bundle: VodCatalogBundle = {
      categories: [
        { category_id: "10", category_name: "VOD - ACTION [EN]", parent_id: 0 },
        { category_id: "20", category_name: "VOD - FRENCH 4K", parent_id: 0 },
      ],
      streams,
      countByCategoryId: { "10": 2, "20": 1 },
      idsByCategory: { "10": [1, 2], "20": [3] },
    };
    const page = listVodItemsFromBundle(bundle, vodStreamByIdMap(streams), {
      categoryId: "all",
      lang: "EN",
      limit: 10,
    });
    expect(page.total).toBe(2);
    expect(page.items.map((m) => m.stream_id)).toEqual([1, 2]);
  });

  it("filters by query server-side", () => {
    const page = listVodItemsFromBundle(vodBundle, byId, {
      categoryId: "all",
      q: "beta",
      limit: 10,
    });
    expect(page.total).toBe(1);
    expect(page.items[0]?.name).toBe("Beta Film");
  });

  it("sorts by rating", () => {
    const page = listVodItemsFromBundle(vodBundle, byId, {
      categoryId: "all",
      sort: "rating",
      limit: 10,
    });
    expect(page.items.map((m) => m.stream_id)).toEqual([3, 1, 5, 4, 2]);
  });

  it("sorts by release date using year in title", () => {
    const streams: VodStream[] = [
      {
        num: 10,
        stream_id: 10,
        name: "Old Film (2010)",
        stream_type: "movie",
        category_id: "10",
        stream_icon: "",
        added: "",
      },
      {
        num: 11,
        stream_id: 11,
        name: "New Film (2024)",
        stream_type: "movie",
        category_id: "10",
        stream_icon: "",
        added: "",
      },
    ];
    const bundle: VodCatalogBundle = {
      categories: [{ category_id: "10", category_name: "Action", parent_id: 0 }],
      streams,
      countByCategoryId: { "10": 2 },
      idsByCategory: { "10": [10, 11] },
    };
    const page = listVodItemsFromBundle(bundle, vodStreamByIdMap(streams), {
      categoryId: "all",
      sort: "release_date",
      limit: 10,
    });
    expect(page.items.map((m) => m.stream_id)).toEqual([11, 10]);
  });

  it("sorts by release date when year is a number (Xtream quirk)", () => {
    const streams: VodStream[] = [
      {
        num: 10,
        stream_id: 10,
        name: "Old Film",
        // Providers sometimes send year as a number — must not call .trim on it.
        year: 2010 as unknown as string,
        stream_type: "movie",
        category_id: "10",
        stream_icon: "",
        added: "",
      },
      {
        num: 11,
        stream_id: 11,
        name: "New Film",
        year: 2024 as unknown as string,
        stream_type: "movie",
        category_id: "10",
        stream_icon: "",
        added: "",
      },
    ];
    const bundle: VodCatalogBundle = {
      categories: [{ category_id: "10", category_name: "Action", parent_id: 0 }],
      streams,
      countByCategoryId: { "10": 2 },
      idsByCategory: { "10": [10, 11] },
    };
    const page = listVodItemsFromBundle(bundle, vodStreamByIdMap(streams), {
      categoryId: "all",
      sort: "release_date",
      limit: 10,
    });
    expect(page.items.map((m) => m.stream_id)).toEqual([11, 10]);
  });

  it("materializes explicit ids", () => {
    const page = listVodItemsFromBundle(vodBundle, byId, {
      streamIds: [2, 1],
      limit: 10,
    });
    expect(page.items.map((m) => m.stream_id)).toEqual([2, 1]);
  });
});

describe("listSeriesItemsFromBundle", () => {
  const seriesStreams: SeriesItem[] = [
    {
      num: 100,
      series_id: 100,
      name: "Show A",
      category_id: "5",
      cover: "",
      rating: "7",
    },
    {
      num: 101,
      series_id: 101,
      name: "Show B",
      category_id: "5",
      cover: "",
      rating: "9",
    },
  ];
  const bundle: SeriesCatalogBundle = {
    categories: [{ category_id: "5", category_name: "TV", parent_id: 0 }],
    streams: seriesStreams,
    countByCategoryId: { "5": 2 },
    idsByCategory: { "5": [100, 101] },
  };
  const byId = seriesItemByIdMap(seriesStreams);

  it("returns series page sorted by rating", () => {
    const page = listSeriesItemsFromBundle(bundle, byId, {
      categoryId: "5",
      sort: "rating",
      limit: 10,
    });
    expect(page.items.map((s) => s.series_id)).toEqual([101, 100]);
  });
});
