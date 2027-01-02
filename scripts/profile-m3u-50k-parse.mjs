/**
 * CPU profile for 50k M3U ingest. Usage:
 *   node --cpu-prof scripts/profile-m3u-50k-parse.mjs production
 *   node --cpu-prof scripts/profile-m3u-50k-parse.mjs reference
 * Summarize with: node --prof-process isolate-*-v8.log | head -40
 */
import { performance } from "node:perf_hooks";
import { createStreamingM3uReadable } from "../src/lib/m3u-playlist-test-fixtures.ts";
import { buildM3uLiveCatalogFromStream } from "../src/lib/m3u-playlist-parse.ts";
import { buildM3uLiveCatalogReferenceMain } from "../src/lib/reference-main/m3u-playlist-parse.ts";

const mode = process.argv[2] === "reference" ? "reference" : "production";
const N = 50_000;

const readable = createStreamingM3uReadable(N, {
  withTvgCountry: true,
  withTvgId: true,
});
const t0 = performance.now();
if (mode === "reference") {
  await buildM3uLiveCatalogReferenceMain(readable, {
    maxLiveEntries: N,
    expectedLiveEntries: N,
  });
} else {
  await buildM3uLiveCatalogFromStream(readable, {
    maxLiveEntries: N,
    expectedLiveEntries: N,
  });
}
console.log(`${mode} ms`, (performance.now() - t0).toFixed(1));