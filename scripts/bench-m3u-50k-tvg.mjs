import { performance } from "node:perf_hooks";
import { buildM3uLiveCatalogFromStream } from "../src/lib/m3u-playlist-parse.ts";
import { createStreamingM3uReadable } from "../src/lib/m3u-playlist-test-fixtures.ts";

async function bench(label, opts) {
  const n = 50_000;
  const t0 = performance.now();
  await buildM3uLiveCatalogFromStream(
    createStreamingM3uReadable(n, opts),
    { maxLiveEntries: n, expectedLiveEntries: n }
  );
  const ms = performance.now() - t0;
  console.log(label, Math.round(ms));
  return ms;
}

const base = await bench("baseline_ms", {});
const withTvg = await bench("with_tvg_ms", {
  withTvgCountry: true,
  withTvgId: true,
});
console.log(
  "regression_pct",
  (((withTvg - base) / base) * 100).toFixed(2)
);