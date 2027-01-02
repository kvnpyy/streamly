#!/usr/bin/env node
/**
 * Cold RSS peak for loading a catalog from binary disk (no Next server).
 * Stand-in for API cold path that only mmap-reads columns.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.dirname(new URL(import.meta.url).pathname);
const mb = (n) => +(n / 1048576).toFixed(1);

async function main() {
  const big = process.argv[2];
  if (!big) {
    console.error("usage: node scripts/pr72-next-cold-catalog-load.mjs <big.m3u>");
    process.exit(1);
  }
  const { buildM3uLiveCatalogFromStream } = await import(
    pathToFileURL(path.join(root, "../src/lib/m3u-playlist-parse.ts")).href
  );
  const { writeLiveCatalogDisk, readLiveCatalogDisk } = await import(
    pathToFileURL(path.join(root, "../src/lib/xtream-catalog-disk-cache.ts")).href
  );
  const { m3uCatalogStreamCount } = await import(
    pathToFileURL(path.join(root, "../src/lib/m3u-compact-catalog.ts")).href
  );

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-next-cold-"));
  process.env.XTREAM_CACHE_DIR = tmp;
  const built = await buildM3uLiveCatalogFromStream(
    fs.createReadStream(big, { highWaterMark: 64 * 1024 }),
    { expectedLiveEntries: 100_000 }
  );
  await writeLiveCatalogDisk("k", {
    categories: built.columns.categories,
    streams: [],
    countByCategoryId: built.columns.countByCategoryId,
    m3uColumns: built.columns,
  });
  built.columns = null;

  globalThis.gc?.();
  const base = process.memoryUsage();
  const t0 = performance.now();
  const disk = await readLiveCatalogDisk("k", Date.now() + 86_400_000);
  const loadMs = performance.now() - t0;
  const after = process.memoryUsage();
  console.log(
    JSON.stringify({
      loadMs: +loadMs.toFixed(0),
      streams: disk?.m3uColumns ? m3uCatalogStreamCount(disk.m3uColumns) : 0,
      settledRssDeltaMb: mb(after.rss - base.rss),
      settledHeapDeltaMb: mb(after.heapUsed - base.heapUsed),
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});