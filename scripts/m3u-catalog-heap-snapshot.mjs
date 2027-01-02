#!/usr/bin/env node
/**
 * Heap snapshot helper for plain-M3U 100k catalog (streaming body).
 * Run: node --expose-gc scripts/m3u-catalog-heap-snapshot.mjs
 */
import { writeHeapSnapshot } from "node:v8";
import { createWriteStream } from "node:fs";
import { performance } from "node:perf_hooks";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");

function gc() {
  globalThis.gc?.();
}

function mem() {
  const m = process.memoryUsage();
  return {
    heapUsedMb: +(m.heapUsed / 1024 / 1024).toFixed(1),
    rssMb: +(m.rss / 1024 / 1024).toFixed(1),
  };
}

async function loadModule(rel) {
  return import(pathToFileURL(path.join(root, rel)).href);
}

async function main() {
  const phase = process.argv[2] ?? "baseline";
  const outDir =
    process.env.M3U_HEAP_DIR ?? path.join(root, ".cache", "m3u-heap");
  const { createStreamingM3uReadable } = await loadModule(
    "src/lib/m3u-playlist-test-fixtures.ts"
  );
  const { buildM3uLiveCatalogFromStream } = await loadModule(
    "src/lib/m3u-playlist-parse.ts"
  );

  gc();
  const baseline = mem();
  const snapBaseline = writeHeapSnapshot(
    path.join(outDir, `heap-${phase}-baseline-${Date.now()}.heapsnapshot`)
  );
  console.log(JSON.stringify({ phase: `${phase}-baseline`, ...baseline, snap: snapBaseline }));

  if (phase === "baseline") return;

  const entryCount = Number(process.env.M3U_HEAP_ENTRIES ?? 100_000);
  const t0 = performance.now();
  const built = await buildM3uLiveCatalogFromStream(
    createStreamingM3uReadable(entryCount),
    { expectedLiveEntries: entryCount }
  );
  const buildMs = performance.now() - t0;
  const peak = mem();

  const retained = {
    categories: built.categories,
    streams: built.streams,
    countByCategoryId: built.countByCategoryId,
    streamIdsByCategory: built.streamIdsByCategory,
    m3uStreamUrlPrefix: built.m3uStreamUrlPrefix,
  };
  const jsonMb = Buffer.byteLength(JSON.stringify(retained), "utf8") / 1024 / 1024;

  const snapPeak = writeHeapSnapshot(
    path.join(outDir, `heap-${phase}-peak-${Date.now()}.heapsnapshot`)
  );
  console.log(
    JSON.stringify({
      phase: `${phase}-peak`,
      buildMs: +buildMs.toFixed(1),
      ...peak,
      jsonMb: +jsonMb.toFixed(2),
      streamCount: built.stats.liveCount,
      snap: snapPeak,
    })
  );

  // Summarize top retainers from snapshot via embedded parser (names only)
  const { getHeapSnapshot } = await import("node:v8");
  const hs = getHeapSnapshot();
  const counts = new Map();
  for await (const chunk of hs) {
    const lines = String(chunk).split("\n");
    for (const line of lines) {
      if (!line.startsWith('"') || line.includes("HeapSnapshot")) continue;
      const m = line.match(/^"([^"]+)"/);
      if (!m) continue;
      const name = m[1];
      const typeMatch = line.match(/\d+,\d+,(string|array|object|code)/);
      const type = typeMatch?.[1] ?? "other";
      const key = `${type}:${name.slice(0, 80)}`;
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
  }
  const top = [...counts.entries()]
    .sort((a, b) => b[1] - a[1])
    .slice(0, 25)
    .map(([k, c]) => ({ k, c }));
  console.log(JSON.stringify({ phase: `${phase}-top-retainers`, top, deltaHeapMb: +(peak.heapUsedMb - baseline.heapUsedMb) }));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});