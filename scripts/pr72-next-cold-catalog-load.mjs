#!/usr/bin/env node
/**
 * Cold-load catalog from .m3ubin in a fresh process (Next API path proxy).
 * Usage:
 *   node --expose-gc --import tsx scripts/pr72-next-cold-catalog-load.mjs prepare <big.m3u>
 *   node --expose-gc --import tsx scripts/pr72-next-cold-catalog-load.mjs read <cacheDir>
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const root = path.dirname(new URL(import.meta.url).pathname);
const mb = (n) => +(n / 1048576).toFixed(1);

async function prepare(bigM3u) {
  const { buildM3uLiveCatalogFromStream } = await import(
    pathToFileURL(path.join(root, "../src/lib/m3u-playlist-parse.ts")).href
  );
  const { writeLiveCatalogDisk } = await import(
    pathToFileURL(path.join(root, "../src/lib/xtream-catalog-disk-cache.ts")).href
  );
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-next-cold-"));
  process.env.XTREAM_CACHE_DIR = tmp;
  const built = await buildM3uLiveCatalogFromStream(
    fs.createReadStream(bigM3u, { highWaterMark: 64 * 1024 }),
    { expectedLiveEntries: 100_000 }
  );
  await writeLiveCatalogDisk("k", {
    categories: built.columns.categories,
    streams: [],
    countByCategoryId: built.columns.countByCategoryId,
    m3uColumns: built.columns,
  });
  console.log(JSON.stringify({ cacheDir: tmp }));
}

async function readCache(cacheDir) {
  process.env.XTREAM_CACHE_DIR = cacheDir;
  const { readLiveCatalogDisk } = await import(
    pathToFileURL(path.join(root, "../src/lib/xtream-catalog-disk-cache.ts")).href
  );
  const { m3uCatalogStreamCount } = await import(
    pathToFileURL(path.join(root, "../src/lib/m3u-compact-catalog.ts")).href
  );
  globalThis.gc?.();
  const base = process.memoryUsage();
  const t0 = performance.now();
  const disk = await readLiveCatalogDisk("k", Date.now());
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

async function main() {
  const [mode, arg] = process.argv.slice(2);
  if (mode === "prepare") {
    if (!arg) throw new Error("prepare requires path to big.m3u");
    await prepare(arg);
    return;
  }
  if (mode === "read") {
    if (!arg) throw new Error("read requires cacheDir");
    await readCache(arg);
    return;
  }
  if (mode === "cold-child" && arg) {
    await readCache(arg);
    return;
  }
  if (mode === "cold" && arg) {
    const prep = await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          "--expose-gc",
          "--import",
          "tsx",
          path.join(root, "pr72-next-cold-catalog-load.mjs"),
          "prepare",
          arg,
        ],
        { stdio: ["ignore", "pipe", "inherit"] }
      );
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code !== 0) reject(new Error(`prepare exit ${code}`));
        else resolve(JSON.parse(out.trim()));
      });
    });
    const cacheDir = prep.cacheDir;
    await new Promise((resolve, reject) => {
      const child = spawn(
        process.execPath,
        [
          "--expose-gc",
          "--import",
          "tsx",
          path.join(root, "pr72-next-cold-catalog-load.mjs"),
          "read",
          cacheDir,
        ],
        { stdio: ["ignore", "pipe", "inherit"], env: { ...process.env } }
      );
      let out = "";
      child.stdout.on("data", (d) => (out += d));
      child.on("error", reject);
      child.on("close", (code) => {
        if (code !== 0) reject(new Error(`read exit ${code}`));
        else {
          console.log(out.trim());
          resolve(undefined);
        }
      });
    });
    return;
  }
  throw new Error(
    "usage: prepare <big.m3u> | read <cacheDir> | cold <big.m3u>"
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});