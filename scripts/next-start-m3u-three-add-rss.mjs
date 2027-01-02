#!/usr/bin/env node
/**
 * Reproduce audit RSS: `next start`, no-Range dummy, cold catalog via API headers,
 * three sequential playlist URLs (simulating URL edits). Samples VmRSS every 50ms.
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

function rssMb(pid) {
  if (!pid) return null;
  try {
    const stat = fs.readFileSync(`/proc/${pid}/status`, "utf8");
    const m = stat.match(/^VmRSS:\s+(\d+)/m);
    return m ? +(Number(m[1]) / 1024).toFixed(1) : null;
  } catch {
    return null;
  }
}

function curlCatalog(playlistUrl) {
  return new Promise((resolve, reject) => {
    const t0 = Date.now();
    const req = http.request(
      {
        hostname: "127.0.0.1",
        port: PORT,
        path: "/api/live/catalog",
        method: "GET",
        headers: {
          "x-iptv-kind": "plain-m3u",
          "x-iptv-playlist-url": playlistUrl,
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
            ms: Date.now() - t0,
          });
        });
      }
    );
    req.on("error", reject);
    req.setTimeout(180_000, () => req.destroy(new Error("timeout")));
    req.end();
  });
}

async function verifyUrl(playlistUrl) {
  const child = spawn(
    process.execPath,
    [
      "--require",
      path.join(root, "scripts/patch-server-only.cjs"),
      "--import",
      "tsx",
      path.join(root, "scripts/m3u-verify-cli.mjs"),
      playlistUrl,
    ],
    { cwd: root, stdio: "ignore" }
  );
  await new Promise((resolve, reject) => {
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`verify ${code}`))));
    child.on("error", reject);
  });
}

async function waitReady(pid) {
  const deadline = Date.now() + 120_000;
  while (Date.now() < deadline) {
    try {
      await new Promise((resolve, reject) => {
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
      const rss = rssMb(pid);
      if (rss != null) return rss;
    } catch {
      await new Promise((r) => setTimeout(r, 300));
    }
  }
  throw new Error("next not ready");
}

async function main() {
  if (!fs.existsSync(BIG)) {
    console.error(JSON.stringify({ error: `missing ${BIG}` }));
    process.exit(2);
  }
  if (!fs.existsSync(path.join(root, ".next/BUILD_ID"))) {
    console.error(JSON.stringify({ error: "run npm run build first" }));
    process.exit(2);
  }

  const cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-3add-"));
  process.env.XTREAM_CACHE_DIR = cacheDir;

  const dummy = spawn(process.execPath, [
    path.join(root, "scripts/dummy-playlist-norange-server.mjs"),
  ], {
    env: { ...process.env, BIG_M3U_PATH: BIG, DUMMY_NORANGE_PORT: String(DUMMY_PORT) },
    stdio: "ignore",
  });
  await new Promise((r) => setTimeout(r, 400));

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

  const samples = [];
  const sampler = setInterval(() => {
    const r = rssMb(next.pid);
    if (r != null) samples.push({ t: Date.now(), rssMb: r });
  }, 50);

  const runs = [];
  try {
    const baseline = await waitReady(next.pid);
    samples.length = 0;

    for (let i = 0; i < 3; i++) {
      const playlistUrl = `http://127.0.0.1:${DUMMY_PORT}/big.m3u?run=${i}&t=${Date.now()}`;
      const runT0 = Date.now();
      const preAddRss = rssMb(next.pid) ?? baseline;
      await verifyUrl(playlistUrl);
      const res = await curlCatalog(playlistUrl);
      await new Promise((r) => setTimeout(r, 2000));
      let settled = rssMb(next.pid);
      if (settled == null) {
        await new Promise((r) => setTimeout(r, 300));
        settled = rssMb(next.pid);
      }
      const runSamples = samples.filter((s) => s.t >= runT0);
      const peak = Math.max(
        ...runSamples.map((s) => s.rssMb),
        settled ?? baseline
      );
      runs.push({
        add: i + 1,
        playlistUrl,
        preAddRssMb: preAddRss,
        verifyThenCatalogMs: res.ms,
        status: res.status,
        bodyBytes: res.bodyBytes,
        peakRssMb: peak,
        settledRssMb: settled,
        peakDeltaFromBaselineMb: +(peak - baseline).toFixed(1),
        peakDeltaFromPreAddMb: +(peak - preAddRss).toFixed(1),
        settledDeltaFromBaselineMb:
          settled != null ? +(settled - baseline).toFixed(1) : null,
        settledDeltaFromPreAddMb:
          settled != null ? +(settled - preAddRss).toFixed(1) : null,
      });
    }

    console.log(
      JSON.stringify({
        baselineRssMb: baseline,
        cacheDir,
        samples: samples.length,
        runs,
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