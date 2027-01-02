#!/usr/bin/env node
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const gc = () => globalThis.gc?.();
const mem = () => {
  const m = process.memoryUsage();
  return { heap: m.heapUsed, rss: m.rss };
};

async function main() {
  const { createStreamingM3uReadable } = await import(
    pathToFileURL(path.join(root, "src/lib/m3u-playlist-test-fixtures.ts")).href
  );
  const { buildM3uLiveCatalogFromStream } = await import(
    pathToFileURL(path.join(root, "src/lib/m3u-playlist-parse.ts")).href
  );
  const { m3uColumnsToJson } = await import(
    pathToFileURL(path.join(root, "src/lib/m3u-compact-catalog.ts")).href
  );

  const n = 100_000;
  gc();
  const baseline = mem();
  const memoryPeak = {
    baselineHeap: baseline.heap,
    baselineRss: baseline.rss,
    peakHeapDelta: 0,
    peakRssDelta: 0,
  };

  const t0 = performance.now();
  const built = await buildM3uLiveCatalogFromStream(
    createStreamingM3uReadable(n, { linesPerPush: 64 }),
    { expectedLiveEntries: n, memoryPeak }
  );
  const ms = performance.now() - t0;
  const peak = mem();

  const jsonBytes = Buffer.byteLength(m3uColumnsToJson(built.columns), "utf8");
  gc();
  const retainedWithCatalog = mem();
  built.columns = null;
  gc();
  const settled = mem();
  const peakHeapDeltaMb = Math.max(
    memoryPeak.peakHeapDelta / 1024 / 1024,
    (peak.heap - baseline.heap) / 1024 / 1024
  );
  const peakRssDeltaMb = Math.max(
    memoryPeak.peakRssDelta / 1024 / 1024,
    (peak.rss - baseline.rss) / 1024 / 1024
  );
  console.log(
    JSON.stringify({
      fullBuildMs: +ms.toFixed(1),
      peakHeapDeltaMb: +peakHeapDeltaMb.toFixed(1),
      peakRssDeltaMb: +peakRssDeltaMb.toFixed(1),
      retainedCatalogHeapMb: +(
        (retainedWithCatalog.heap - baseline.heap) /
        1024 /
        1024
      ).toFixed(1),
      retainedHeapMb: +((settled.heap - baseline.heap) / 1024 / 1024).toFixed(1),
      catalogJsonMb: +(jsonBytes / 1024 / 1024).toFixed(2),
    })
  );
}

main();