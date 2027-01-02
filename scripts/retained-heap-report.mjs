#!/usr/bin/env node
import { execFileSync } from "node:child_process";
import path from "node:path";

const root = process.cwd();
const files = [
  "src/lib/xtream-upstream-cache.retained-heap.test.ts",
  "src/lib/live-catalog-stream-map.retained-heap.test.ts",
  "src/lib/on-air-guide-server.retained-heap.test.ts",
  "src/lib/vod-catalog-server-cache.retained-heap.test.ts",
];

const probe = `
import { heapUsedAfterGc, mb } from "./src/lib/gc-heap-test-utils.ts";
import { clearXtreamUpstreamCache, setXtreamUpstreamCached, xtreamUpstreamCacheKey } from "./src/lib/xtream-upstream-cache.ts";

const baseline = heapUsedAfterGc();
const body = "x".repeat(8 * 1024 * 1024);
for (let i = 0; i < 40; i++) {
  setXtreamUpstreamCached(
    xtreamUpstreamCacheKey({ server: "https://p-" + i, username: "u", password: "p" }, { action: "get_vod_streams" }),
    body,
    "get_vod_streams",
    1_000
  );
}
clearXtreamUpstreamCache();
console.log(JSON.stringify({ upstream: +mb(heapUsedAfterGc() - baseline).toFixed(2) }));
`;

const out = execFileSync(
  process.execPath,
  ["--expose-gc", "--import", "tsx", "-e", probe],
  { cwd: root, encoding: "utf8", maxBuffer: 8 * 1024 * 1024 }
);
console.log("quick-probe", out.trim());

for (const f of files) {
  try {
    execFileSync("npx", ["vitest", "run", f], {
      cwd: root,
      stdio: "pipe",
      encoding: "utf8",
    });
    console.log(f, "PASS");
  } catch (e) {
    console.log(f, "FAIL", e.stdout?.slice(-400) ?? e.message);
  }
}