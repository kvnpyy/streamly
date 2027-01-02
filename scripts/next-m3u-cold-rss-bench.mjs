#!/usr/bin/env node
/**
 * Cold M3U ingest through the real /api/live/catalog route handler (Next server code path).
 * Uses node:http fetch to a no-Range dummy playlist, then invokes the route in-process.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const mb = (n) => +(n / 1048576).toFixed(1);
const root = path.dirname(new URL(import.meta.url).pathname);

async function ensureDummy() {
  const big =
    process.env.BIG_M3U_PATH ??
    "/cursor/stores/bot/streamly-pr72-perf/big.m3u";
  if (!fs.existsSync(big)) {
    throw new Error(`big.m3u missing at ${big}`);
  }
  const child = spawn(
    process.execPath,
    [path.join(root, "dummy-playlist-norange-server.mjs")],
    {
      env: { ...process.env, BIG_M3U_PATH: big, DUMMY_NORANGE_PORT: "3097" },
      stdio: "ignore",
      detached: true,
    }
  );
  child.unref();
  await new Promise((r) => setTimeout(r, 400));
}

async function main() {
  await ensureDummy();
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-next-cold-"));
  process.env.XTREAM_CACHE_DIR = tmp;

  const { GET } = await import(
    pathToFileURL(path.join(root, "../src/app/api/live/catalog/route.ts")).href
  );
  const { NextRequest } = await import("next/server");

  const creds = {
    kind: "plain-m3u",
    playlistUrl: "http://127.0.0.1:3097/big.m3u",
  };

  const req = new NextRequest("http://127.0.0.1/api/live/catalog", {
    headers: {
      "x-iptv-kind": "plain-m3u",
      "x-iptv-playlist-url": creds.playlistUrl,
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

  console.log(
    JSON.stringify({
      status: res.status,
      bodyBytes: text.length,
      catalogMs: +ms.toFixed(0),
      baseRssMb: mb(base.rss),
      peakRssDeltaMb: mb(peak.rss - base.rss),
      settledRssDeltaMb: mb(settled.rss - base.rss),
      peakHeapDeltaMb: mb(peak.heapUsed - base.heapUsed),
      settledHeapDeltaMb: mb(settled.heapUsed - base.heapUsed),
    })
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});