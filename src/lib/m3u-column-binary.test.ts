import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { m3uCatalogStreamCount } from "@/lib/m3u-compact-catalog";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import {
  readLiveCatalogDisk,
  writeLiveCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";

describe("m3u column binary disk cache", () => {
  it("writes and reads packed columns without JSON", async () => {
    const body =
      '#EXTM3U\n#EXTINF:-1 group-title="News",One\nhttp://cdn.test/live/a/1.m3u8\n';
    const built = await buildM3uLiveCatalogFromStream(Readable.from([body]));
    const bundle = {
      categories: built.columns.categories,
      streams: [],
      countByCategoryId: built.columns.countByCategoryId,
      m3uStreamUrlPrefix: built.columns.m3uStreamUrlPrefix,
      m3uColumns: built.columns,
    };
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-m3ubin-"));
    process.env.XTREAM_CACHE_DIR = tmp;
    await writeLiveCatalogDisk("bench-key", bundle);
    const names = fs.readdirSync(tmp);
    expect(names.some((n) => n.endsWith(".m3ubin"))).toBe(true);

    const disk = await readLiveCatalogDisk("bench-key", Date.now() + 60_000);
    expect(disk?.m3uColumns).toBeTruthy();
    expect(m3uCatalogStreamCount(disk!.m3uColumns!)).toBe(1);
    expect(disk!.streams).toEqual([]);
  });
});