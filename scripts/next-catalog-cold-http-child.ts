/**
 * Fresh-process cold M3U catalog ingest (Next route handler + real HTTP).
 * Spawned by next-catalog-cold-http-standalone.mjs / perf tests.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { NextRequest } from "next/server";

const BIG =
  process.env.BIG_M3U_PATH ??
  "/cursor/stores/bot/streamly-pr72-perf/big.m3u";

function mb(n: number): number {
  return +(n / 1048576).toFixed(1);
}

async function main() {
  if (!fs.existsSync(BIG)) {
    console.log(JSON.stringify({ skipped: true, reason: "big.m3u missing" }));
    return;
  }

  const dummy = spawn(process.execPath, [
    path.join(process.cwd(), "scripts/dummy-playlist-norange-server.mjs"),
  ], {
    env: { ...process.env, BIG_M3U_PATH: BIG, DUMMY_NORANGE_PORT: "3097" },
    stdio: "ignore",
  });
  await new Promise((r) => setTimeout(r, 500));

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-next-cold-"));
  process.env.XTREAM_CACHE_DIR = tmp;

  const { GET } = await import("@/app/api/live/catalog/route");

  const req = new NextRequest("http://127.0.0.1/api/live/catalog", {
    headers: {
      "x-iptv-kind": "plain-m3u",
      "x-iptv-playlist-url": "http://127.0.0.1:3097/big.m3u",
      "x-live-catalog-slim": "1",
    },
  });

  globalThis.gc?.();
  const base = process.memoryUsage();
  const t0 = performance.now();
  const res = await GET(req);
  const ms = performance.now() - t0;
  const text = await res.text();
  const peak = process.memoryUsage();
  globalThis.gc?.();
  const settled = process.memoryUsage();

  dummy.kill();

  const payload = {
    status: res.status,
    catalogMs: +ms.toFixed(0),
    bodyBytes: text.length,
    peakRssDeltaMb: mb(peak.rss - base.rss),
    settledRssDeltaMb: mb(settled.rss - base.rss),
    peakHeapDeltaMb: mb(peak.heapUsed - base.heapUsed),
    settledHeapDeltaMb: mb(settled.heapUsed - base.heapUsed),
  };
  const outPath = process.env.COLD_RSS_OUT;
  if (outPath) {
    fs.writeFileSync(outPath, JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});