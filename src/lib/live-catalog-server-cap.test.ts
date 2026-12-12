import { mkdtemp, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildLiveCategoryCounts } from "@/lib/live-category-counts";
import { getShelfCategoriesForRegion } from "@/lib/live-catalog-shelf-category-cache";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
import {
  finalizeLiveCatalogAsync,
  MAX_LIVE_CATALOG_STREAMS,
  MAX_SERVER_LIVE_CATALOG_STREAMS,
} from "@/lib/xtream-live-catalog";
import {
  liveCatalogDiskKey,
  readLiveCatalogDisk,
  writeLiveCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";
import type { Category, LiveStream } from "@/lib/xtream-types";

function stream(id: number, categoryId: string): LiveStream {
  return {
    num: id,
    name: "Channel " + id,
    stream_type: "live",
    stream_id: id,
    stream_icon: "",
    added: "",
    category_id: categoryId,
  } as LiveStream;
}

/** A 25k-channel panel: 24,000 US rows first, Asia and the Philippines last. */
function bigPanel() {
  const categories: Category[] = [
    { category_id: "1", category_name: "US | GENERAL", parent_id: 0 },
    { category_id: "2", category_name: "|AS| ARMENIA", parent_id: 0 },
    { category_id: "3", category_name: "|AS| PHILIPPINES", parent_id: 0 },
  ];
  const rows: LiveStream[] = [];
  let id = 1;
  for (let i = 0; i < 17_950; i++) rows.push(stream(id++, "1"));
  for (let i = 0; i < 57; i++) rows.push(stream(id++, "2"));
  for (let i = 0; i < 6_000; i++) rows.push(stream(id++, "1"));
  for (let i = 0; i < 66; i++) rows.push(stream(id++, "3"));
  return { categories, rows };
}

function asiaCategoryNames(streams: LiveStream[], categories: Category[]) {
  const allowed = new Set(categories.map((c) => String(c.category_id)));
  const counts = buildLiveCategoryCounts(streams, {
    hideAdult: false,
    parentalUnlocked: true,
    allowedCatIds: allowed,
  });
  return getShelfCategoriesForRegion(
    "k-" + streams.length,
    "Asia",
    categories,
    counts,
    buildStreamIdsByCategory(streams)
  ).map((c) => c.category_name);
}

describe("live catalogue stream cap", () => {
  it("keeps the browser cap at 18k and the server cap well above it", () => {
    expect(MAX_LIVE_CATALOG_STREAMS).toBe(18_000);
    expect(MAX_SERVER_LIVE_CATALOG_STREAMS).toBeGreaterThan(24_000);
  });

  it("the old 18k cut hid the Philippines category on a big panel (regression)", async () => {
    const { categories, rows } = bigPanel();
    const cut = await finalizeLiveCatalogAsync(rows);
    expect(cut).toHaveLength(MAX_LIVE_CATALOG_STREAMS);
    expect(asiaCategoryNames(cut, categories)).toEqual(["|AS| ARMENIA"]);
  });

  it("the server cap keeps every category of a 24k panel", async () => {
    const { categories, rows } = bigPanel();
    const kept = await finalizeLiveCatalogAsync(
      rows,
      undefined,
      MAX_SERVER_LIVE_CATALOG_STREAMS
    );
    expect(kept).toHaveLength(rows.length);
    expect(asiaCategoryNames(kept, categories).sort()).toEqual([
      "|AS| ARMENIA",
      "|AS| PHILIPPINES",
    ]);
  });

  it("still truncates beyond the server cap", async () => {
    const rows = Array.from({ length: 10 }, (_, i) => stream(i + 1, "1"));
    expect(await finalizeLiveCatalogAsync(rows, undefined, 4)).toHaveLength(4);
  });
});

describe("disk cache of legacy truncated catalogues", () => {
  let dir: string;
  const prev = process.env.XTREAM_CACHE_DIR;
  beforeEach(async () => {
    dir = await mkdtemp(path.join(os.tmpdir(), "live-cat-"));
    process.env.XTREAM_CACHE_DIR = dir;
  });
  afterEach(async () => {
    if (prev === undefined) delete process.env.XTREAM_CACHE_DIR;
    else process.env.XTREAM_CACHE_DIR = prev;
    await rm(dir, { recursive: true, force: true });
  });

  const creds = { server: "http://example.test", username: "u", password: "p" };

  it("ignores a bundle that was cut at exactly 18,000 streams, even as stale", async () => {
    const key = liveCatalogDiskKey(creds);
    const streams = Array.from({ length: 18_000 }, (_, i) => stream(i + 1, "1"));
    await writeLiveCatalogDisk(key, { categories: [], streams });
    expect(await readLiveCatalogDisk(key)).toBeNull();
    expect(await readLiveCatalogDisk(key, Date.now() + 1e9, { allowStale: true })).toBeNull();
  });

  it("serves normal-size bundles as before", async () => {
    const key = liveCatalogDiskKey(creds);
    const streams = Array.from({ length: 25_000 }, (_, i) => stream(i + 1, "1"));
    await writeLiveCatalogDisk(key, { categories: [], streams });
    expect((await readLiveCatalogDisk(key))?.streams).toHaveLength(25_000);
  });
});

