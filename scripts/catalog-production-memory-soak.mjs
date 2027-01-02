#!/usr/bin/env node
/**
 * Production-like catalog memory soak: large JSON catalogs, rotating distinct users,
 * TTL churn (re-parse from disk), upstream body cache + JSON.parse, transcode sweep.
 *
 * Run: node --expose-gc --require scripts/patch-server-only.cjs --import tsx scripts/catalog-production-memory-soak.mjs
 */
import fs from "node:fs";
import fsp from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const repoRoot = process.cwd();
await import(
  pathToFileURL(path.join(repoRoot, "scripts/patch-server-only.cjs")).href
).catch(() => {});

function mb(n) {
  return +(n / 1048576).toFixed(1);
}

function parseArg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  return Number(hit.split("=")[1]) || fallback;
}

function parseArgStr(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!hit) return fallback;
  return hit.split("=").slice(1).join("=");
}

const users = parseArg("users", 32);
const rounds = parseArg("rounds", 10);
const vodStreams = parseArg("vodStreams", 36_000);
const seriesStreams = parseArg("seriesStreams", 5_000);
const liveStreams = parseArg("liveStreams", 40_000);
const label = parseArgStr("label", "pr");

process.env.XTREAM_CACHE_DIR = fs.mkdtempSync(
  path.join(os.tmpdir(), "streamly-prod-soak-")
);

const { bundleVodWithIndex, bundleSeriesWithIndex } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/vod-catalog-bundle.ts")).href
);
const { writeCatalogDisk, catalogDiskKey, writeLiveCatalogDisk, liveCatalogDiskKey } =
  await import(
    pathToFileURL(path.join(repoRoot, "src/lib/xtream-catalog-disk-cache.ts")).href
  );
const { buildStreamIdsByCategory } = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/live-stream-index.ts")).href
);

function makeVodStreams(n, base) {
  const streams = [];
  for (let i = 0; i < n; i++) {
    streams.push({
      num: i + 1,
      stream_id: base + i,
      name: `Feature ${base}-${i} · EN · 1080p`,
      stream_type: "movie",
      category_id: String((i % 200) + 1),
      stream_icon: `http://cdn.example/posters/${(i % 500) + 1}.jpg`,
      added: String(1_700_000_000 + (i % 50_000)),
      rating: "7.1",
      rating_5based: 3.6,
      container_extension: "mkv",
      direct_source: `http://cdn.example/vod/${i}/movie.mkv`,
      custom_sid: i % 17 === 0 ? `sid-${i}` : undefined,
      is_adult: i % 91 === 0 ? 1 : 0,
    });
  }
  return streams;
}

function makeSeries(n, base) {
  const streams = [];
  for (let i = 0; i < n; i++) {
    streams.push({
      num: i + 1,
      series_id: base + i,
      name: `Series ${base}-${i}`,
      cover: `http://cdn.example/series/${i}.jpg`,
      category_id: String((i % 80) + 1),
      plot: `Plot line ${i} `.repeat(3),
      rating: "8.0",
      rating_5based: 4,
      backdrop_path: [`http://cdn.example/back/${i}.jpg`],
      cast: `Actor ${i}`,
      director: `Director ${i % 40}`,
      episode_run_time: String(45 + (i % 20)),
      youtube_trailer: i % 3 === 0 ? `yt-${i}` : "",
    });
  }
  return streams;
}

function makeLive(n, base) {
  const streams = [];
  for (let i = 0; i < n; i++) {
    streams.push({
      num: i + 1,
      stream_id: base + i,
      name: `Channel ${base}-${i} HD`,
      stream_type: "live",
      category_id: String((i % 150) + 1),
      stream_icon: `http://cdn.example/icons/${i % 300}.png`,
      added: "1700000000",
      tv_archive: i % 5 === 0 ? 1 : 0,
      tv_archive_duration: i % 5 === 0 ? 72 : 0,
      direct_source: `http://cdn.example/live/${i}/index.m3u8`,
      custom_sid: i % 23 === 0 ? `live-sid-${i}` : undefined,
      is_adult: 0,
    });
  }
  return streams;
}

const credsList = Array.from({ length: users }, (_, u) => ({
  server: `http://provider-${u}.example`,
  username: `user_${u}`,
  password: "pass",
}));

console.error(
  `[soak] writing ${users} users — vod=${vodStreams} live=${liveStreams} series=${seriesStreams} catalogs…`
);

for (let u = 0; u < credsList.length; u++) {
  const creds = credsList[u];
  const base = u * 1_000_000;
  const vodCats = Array.from({ length: 200 }, (_, i) => ({
    category_id: String(i + 1),
    category_name: `VodCat ${i}`,
    parent_id: 0,
  }));
  await writeCatalogDisk(
    catalogDiskKey("vod", creds),
    bundleVodWithIndex(vodCats, makeVodStreams(vodStreams, base + 1))
  );
  const seriesCats = Array.from({ length: 80 }, (_, i) => ({
    category_id: String(i + 1),
    category_name: `SeriesCat ${i}`,
    parent_id: 0,
  }));
  await writeCatalogDisk(
    catalogDiskKey("series", creds),
    bundleSeriesWithIndex(seriesCats, makeSeries(seriesStreams, base + 1))
  );
  const liveCats = Array.from({ length: 150 }, (_, i) => ({
    category_id: String(i + 1),
    category_name: `LiveCat ${i}`,
    parent_id: 0,
  }));
  const live = makeLive(liveStreams, base + 1);
  const idx = buildStreamIdsByCategory(live);
  await writeLiveCatalogDisk(liveCatalogDiskKey(creds), {
    categories: liveCats,
    streams: live,
    countByCategoryId: Object.fromEntries(
      Object.entries(idx).map(([k, v]) => [k, v.length])
    ),
    streamIdsByCategory: idx,
  });
}

const vodMod = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/vod-catalog-server-cache.ts")).href
);
const liveMod = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/live-catalog-server-cache.ts")).href
);
const upstream = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/xtream-upstream-cache.ts")).href
);
const transcode = await import(
  pathToFileURL(path.join(repoRoot, "src/lib/vod-transcode.ts")).href
).catch(() => null);

const {
  getCachedVodCatalogEntry,
  getCachedSeriesCatalogEntry,
  __vodCatalogCacheSizeForTests: vodSizeFn,
  __seriesCatalogCacheSizeForTests: seriesSizeFn,
  __expireVodAndSeriesCatalogMemoryForTests: expireVodSeries,
} = vodMod;
const {
  getCachedLiveCatalogEntry,
  __liveCatalogCacheSizeForTests: liveSizeFn,
  __expireLiveCatalogMemoryForTests: expireLive,
} = liveMod;

const transcodeRoot = await fsp.mkdtemp(
  path.join(os.tmpdir(), "streamly-prod-soak-tc-")
);

const samples = [];
globalThis.gc?.();
const baseMem = process.memoryUsage();

for (let r = 0; r < rounds; r++) {
  for (let u = 0; u < credsList.length; u++) {
    const creds = credsList[u];
    const rot = credsList[(u + r) % credsList.length];
    await getCachedVodCatalogEntry(rot);
    await getCachedSeriesCatalogEntry(rot);
    await getCachedLiveCatalogEntry(rot);

    const key = upstream.xtreamUpstreamCacheKey(rot, {
      action: "get_vod_streams",
    });
    const body = JSON.stringify({
      streams: makeVodStreams(Math.min(8000, vodStreams), u + r * 1000),
    });
    upstream.setXtreamUpstreamCached(key, body, "get_vod_streams", Date.now());
    const hit = upstream.getXtreamUpstreamCached(key);
    if (hit) JSON.parse(hit);

    if (transcode?.__registerTranscodeJobForTests && u % 4 === 0) {
      const jobKey = `soak-${r}-${u}`;
      const dir = path.join(transcodeRoot, jobKey);
      await fsp.mkdir(dir, { recursive: true });
      const manifest = [
        "#EXTM3U",
        "#EXT-X-VERSION:7",
        "#EXT-X-TARGETDURATION:4",
        "#EXTINF:4.0,",
        "seg_00000.m4s",
        "#EXT-X-ENDLIST",
      ].join("\n");
      await fsp.writeFile(path.join(dir, "index.m3u8"), manifest, "utf8");
      await fsp.writeFile(path.join(dir, "seg_00000.m4s"), Buffer.alloc(128));
      transcode.__registerTranscodeJobForTests({
        key: jobKey,
        dir,
        upstream: `http://127.0.0.1/vod-${r}-${u}.mp4`,
        proc: null,
        state: "ready",
        durationSec: 4,
        startOffsetSec: 0,
        lastViewerAt: 0,
        hasPlayerViewer: false,
      });
    }
  }

  expireVodSeries?.();
  expireLive?.();

  for (let u = 0; u < credsList.length; u++) {
    const rot = credsList[(u + r + 1) % credsList.length];
    await getCachedVodCatalogEntry(rot);
    await getCachedSeriesCatalogEntry(rot);
    await getCachedLiveCatalogEntry(rot);
  }

  if (transcode?.evictIdleFinishedTranscodeJobsFromMemory) {
    await transcode.evictIdleFinishedTranscodeJobsFromMemory();
  }

  const mu = process.memoryUsage();
  samples.push({
    round: r + 1,
    rssMb: mb(mu.rss),
    rssDeltaMb: mb(mu.rss - baseMem.rss),
    heapMb: mb(mu.heapUsed),
    heapDeltaMb: mb(mu.heapUsed - baseMem.heapUsed),
    vodCacheEntries: vodSizeFn?.() ?? null,
    seriesCacheEntries: seriesSizeFn?.() ?? null,
    liveCacheEntries: liveSizeFn?.() ?? null,
    upstreamEntries: upstream.xtreamUpstreamCacheSizeForTests?.() ?? null,
  });
  globalThis.gc?.();
}

const result = {
  label,
  gitSha: process.env.SOAK_GIT_SHA || "unknown",
  users,
  rounds,
  vodStreams,
  liveStreams,
  seriesStreams,
  samples,
};
console.log(JSON.stringify(result, null, 2));