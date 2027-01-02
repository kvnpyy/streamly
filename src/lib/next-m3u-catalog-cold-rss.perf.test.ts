import { execFileSync } from "node:child_process";
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

vi.mock("server-only", () => ({}));

const BIG =
  process.env.BIG_M3U_PATH ??
  "/cursor/stores/bot/streamly-pr72-perf/big.m3u";

const IS_CHILD = process.env.COLD_RSS_CHILD === "1";

function mb(n: number): number {
  return +(n / 1048576).toFixed(1);
}

type ColdMetrics = {
  peakRssDeltaMb: number;
  settledRssDeltaMb: number;
  settledHeapDeltaMb?: number;
  bodyBytes: number;
  catalogMs: number;
};

async function coldCatalogMetricsInProcess(): Promise<ColdMetrics> {
  const dummy = spawn(
    process.execPath,
    [path.join(process.cwd(), "scripts/dummy-playlist-norange-server.mjs")],
    {
      env: {
        ...process.env,
        BIG_M3U_PATH: BIG,
        DUMMY_NORANGE_PORT: "3097",
      },
      stdio: "ignore",
    }
  );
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

  expect(res.status).toBe(200);

  return {
    catalogMs: +ms.toFixed(0),
    bodyBytes: text.length,
    peakRssDeltaMb: mb(peak.rss - base.rss),
    settledRssDeltaMb: mb(settled.rss - base.rss),
    settledHeapDeltaMb: mb(settled.heapUsed - base.heapUsed),
  };
}

function coldCatalogMetricsSubprocess(): ColdMetrics {
  const outFile = path.join(
    os.tmpdir(),
    `streamly-cold-rss-${process.pid}-${Date.now()}.json`
  );
  const childScript = path.join(
    process.cwd(),
    "scripts/next-catalog-cold-http-child.ts"
  );
  execFileSync(
    process.execPath,
    [
      "--expose-gc",
      "--require",
      path.join(process.cwd(), "scripts/patch-server-only.cjs"),
      "--import",
      "tsx",
      childScript,
    ],
    {
      encoding: "utf8",
      env: {
        ...process.env,
        COLD_RSS_OUT: outFile,
      },
      maxBuffer: 8 * 1024 * 1024,
    }
  );
  return JSON.parse(fs.readFileSync(outFile, "utf8")) as ColdMetrics;
}

describe("Next catalog route cold RSS (plain M3U HTTP)", () => {
  it.skipIf(!fs.existsSync(BIG) || !IS_CHILD)(
    "COLD RSS child process",
    async () => {
      const metrics = await coldCatalogMetricsInProcess();
      const outPath = process.env.COLD_RSS_OUT;
      if (outPath) {
        fs.writeFileSync(outPath, JSON.stringify(metrics));
      } else {
        console.log(JSON.stringify(metrics));
      }
    },
    120_000
  );

  it.skipIf(!fs.existsSync(BIG) || IS_CHILD)(
    "ingests via /api/live/catalog without JSON.stringify blowup",
    () => {
      const metrics = coldCatalogMetricsSubprocess();
      console.log(JSON.stringify(metrics));
      expect(metrics.bodyBytes).toBeLessThan(512 * 1024);
      expect(metrics.peakRssDeltaMb).toBeLessThan(90);
      expect(metrics.settledHeapDeltaMb ?? metrics.settledRssDeltaMb).toBeLessThan(
        40
      );
    },
    180_000
  );
});