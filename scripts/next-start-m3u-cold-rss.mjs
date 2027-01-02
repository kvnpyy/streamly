#!/usr/bin/env node
/**
 * Measure RSS on a running `next start` during real cold plain-M3U catalog ingest.
 * No Range on playlist server. Requires prior `npm run build`.
 */
import { spawn } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const BIG =
  process.env.BIG_M3U_PATH ??
  "/cursor/stores/bot/streamly-pr72-perf/big.m3u";
const PORT = Number(process.env.NEXT_COLD_BENCH_PORT ?? 3099);
const DUMMY_PORT = Number(process.env.DUMMY_NORANGE_PORT ?? 3097);

function mb(kb) {
  return +(kb / 1024).toFixed(1);
}

function rssMb(pid) {
  if (!pid) return null;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/status`, "utf8");
    const m = stat.match(/^VmRSS:\s+(\d+)/m);
    return m ? mb(Number(m[1])) : null;
  } catch {
    return null;
  }
}

function curlCatalog() {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: PORT,
        path: "/api/live/catalog",
        method: "GET",
        headers: {
          "x-iptv-kind": "plain-m3u",
          "x-iptv-playlist-url": `http://127.0.0.1:${DUMMY_PORT}/big.m3u?cold=${Date.now()}`,
          "x-live-catalog-slim": "1",
        },
      },
      (res) => {
        const chunks = [];
        res.on("data", (d) => chunks.push(d));
        res.on("end", () => {
          resolve({
            status: res.statusCode ?? 0,
            bodyBytes: Buffer.concat(chunks).length,
          });
        });
      }
    );
    req.on("error", reject);
    req.setTimeout(180_000, () => {
      req.destroy(new Error("catalog request timeout"));
    });
    req.end();
  });
}

async function waitUntilReady(pid) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    const rss = rssMb(pid);
    try {
      const probe = await new Promise((resolve, reject) => {
        const req = http.get(`http://127.0.0.1:${PORT}/`, (res) => {
          res.resume();
          resolve(res.statusCode);
        });
        req.on("error", reject);
        req.setTimeout(3000, () => {
          req.destroy();
          reject(new Error("timeout"));
        });
      });
      if (probe && rss != null) return rss;
    } catch {
      await new Promise((r) => setTimeout(r, 250));
    }
  }
  throw new Error("next start did not become ready");
}

async function main() {
  if (!fs.existsSync(BIG)) {
    console.error(JSON.stringify({ error: `big.m3u missing at ${BIG}` }));
    process.exit(2);
  }
  if (!fs.existsSync(path.join(root, ".next/BUILD_ID"))) {
    console.error(JSON.stringify({ error: "run npm run build first" }));
    process.exit(2);
  }

  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-next-start-cold-"));

  const dummy = spawn(process.execPath, [
    path.join(root, "scripts/dummy-playlist-norange-server.mjs"),
  ], {
    env: { ...process.env, BIG_M3U_PATH: BIG, DUMMY_NORANGE_PORT: String(DUMMY_PORT) },
    stdio: "ignore",
  });
  await new Promise((r) => setTimeout(r, 500));

  const next = spawn(
    process.execPath,
    [path.join(root, "node_modules/next/dist/bin/next"), "start", "-p", String(PORT)],
    {
      cwd: root,
      env: {
        ...process.env,
        NODE_ENV: "production",
        XTREAM_CACHE_DIR: cacheDir,
        PORT: String(PORT),
      },
      stdio: "ignore",
    }
  );

  let peakDuring = 0;
  const sampler = setInterval(() => {
    const r = rssMb(next.pid);
    if (r != null) peakDuring = Math.max(peakDuring, r);
  }, 25);

  try {
    const baselineRss = await waitUntilReady(next.pid);
    peakDuring = Math.max(peakDuring, baselineRss);

    const t0 = Date.now();
    const result = await curlCatalog();
    const catalogMs = Date.now() - t0;
    if (result.status !== 200) {
      throw new Error(`catalog HTTP ${result.status}`);
    }
    const peakRss = Math.max(peakDuring, rssMb(next.pid) ?? baselineRss);
    await new Promise((r) => setTimeout(r, 2000));
    globalThis.gc?.();
    await new Promise((r) => setTimeout(r, 500));
    let settledRss = rssMb(next.pid);
    if (settledRss == null && next.exitCode == null) {
      await new Promise((r) => setTimeout(r, 500));
      settledRss = rssMb(next.pid);
    }

    console.log(
      JSON.stringify({
        baselineRssMb: baselineRss,
        peakRssMb: peakRss,
        settledRssMb: settledRss,
        peakRssDeltaMb: +(peakRss - baselineRss).toFixed(1),
        settledRssDeltaMb:
          settledRss != null ? +(settledRss - baselineRss).toFixed(1) : null,
        catalogMs,
        status: result.status,
        bodyBytes: result.bodyBytes,
        cacheDir,
      })
    );
  } finally {
    clearInterval(sampler);
    dummy.kill();
    next.kill();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});