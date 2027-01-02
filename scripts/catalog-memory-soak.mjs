#!/usr/bin/env node
/**
 * Simulates users loading distinct on-disk VOD catalogs; prints RSS/heap per round.
 * Run: node --expose-gc --import tsx scripts/catalog-memory-soak.mjs [--users=16] [--rounds=6]
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repoRoot = process.cwd();

function mb(n) {
  return +(n / 1048576).toFixed(1);
}

function parseArg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  return Number(hit.split("=")[1]) || fallback;
}

function makeStreams(n, base) {
  const streams = [];
  for (let i = 0; i < n; i++) {
    streams.push({
      num: i + 1,
      stream_id: base + i,
      name: `Title ${base}-${i} · region`,
      stream_type: "movie",
      category_id: String((i % 40) + 1),
      stream_icon: "http://cdn.example/i.png",
      added: String(1_700_000_000 + i),
      rating: "7.0",
      rating_5based: 3.5,
    });
  }
  return streams;
}

const users = parseArg("users", 16);
const rounds = parseArg("rounds", 6);

process.env.XTREAM_CACHE_DIR = fs.mkdtempSync(
  path.join(os.tmpdir(), "streamly-soak-")
);

let getCacheSize = () => null;
try {
  const { getCatalogMemoryCache } = await import(
    pathToFileURL(path.join(repoRoot, "src/lib/catalog-memory-cache.ts")).href
  );
  getCacheSize = () => getCatalogMemoryCache().size;
} catch {
  getCacheSize = () => null;
}

const vodMod = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/vod-catalog-server-cache.ts")).href
);
const { getCachedVodCatalogEntry } = vodMod;
const evictVod =
  vodMod.evictVodCatalogMemoryCache ??
  (() => {
    /* main: no-op */
  });

const { writeCatalogDisk, catalogDiskKey } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/xtream-catalog-disk-cache.ts")).href
);
const { bundleVodWithIndex } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/vod-catalog-bundle.ts")).href
);

const credsList = Array.from({ length: users }, (_, u) => ({
  server: `http://provider-${u}.example`,
  username: `user_${u}`,
  password: "pass",
}));

for (let u = 0; u < credsList.length; u++) {
  const creds = credsList[u];
  const categories = Array.from({ length: 40 }, (_, i) => ({
    category_id: String(i + 1),
    category_name: `Cat ${i}`,
    parent_id: 0,
  }));
  const streams = makeStreams(1200, u * 10_000);
  const bundle = bundleVodWithIndex(categories, streams);
  await writeCatalogDisk(catalogDiskKey("vod", creds), bundle);
}

const samples = [];
globalThis.gc?.();
const base = process.memoryUsage();

for (let r = 0; r < rounds; r++) {
  for (const creds of credsList) {
    await getCachedVodCatalogEntry(creds);
  }
  const mu = process.memoryUsage();
  const cacheEntries = getCacheSize();
  samples.push({
    round: r + 1,
    rssDeltaMb: mb(mu.rss - base.rss),
    heapDeltaMb: mb(mu.heapUsed - base.heapUsed),
    cacheEntries: cacheEntries ?? `main-vod-map:${users}`,
  });
  globalThis.gc?.();
}

for (const creds of credsList) evictVod(creds);
try {
  const { getCatalogMemoryCache } = await import(
    pathToFileURL(path.join(repoRoot, "src/lib/catalog-memory-cache.ts")).href
  );
  getCatalogMemoryCache().clear();
} catch {
  /* main */
}

const result = {
  branch: process.env.SOAK_BRANCH_LABEL || "pr",
  gitSha: process.env.SOAK_GIT_SHA || "unknown",
  users,
  rounds,
  streamRowsPerCatalog: 1200,
  samples,
};
console.log(JSON.stringify(result, null, 2));