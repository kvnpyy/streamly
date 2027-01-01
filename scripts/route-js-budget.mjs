#!/usr/bin/env node
import { readFileSync, statSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const nextDir = path.join(root, ".next");

const ROUTE_MANIFEST = {
  "/app/page": ["server", "app", "app", "page_client-reference-manifest.js"],
  "/app/movies/page": [
    "server",
    "app",
    "app",
    "movies",
    "page_client-reference-manifest.js",
  ],
};

const BUDGETS = {
  "/app/page": 410_000,
  "/app/movies/page": 525_000,
};

function chunkBytes(relative) {
  const file = path.join(nextDir, relative);
  if (!existsSync(file)) return 0;
  return statSync(file).size;
}

function pageJsBytes(routeKey) {
  const manifestPath = path.join(nextDir, ...ROUTE_MANIFEST[routeKey]);
  if (!existsSync(manifestPath)) {
    throw new Error(`Missing client manifest: ${manifestPath}`);
  }
  const raw = readFileSync(manifestPath, "utf8");
  const chunkSet = new Set();
  const re = /static\/chunks\/[^"']+\.js/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    chunkSet.add(m[0]);
  }
  let total = 0;
  for (const rel of chunkSet) {
    total += chunkBytes(rel);
  }
  return { total, chunks: chunkSet.size };
}

function main() {
  let failed = false;
  for (const route of Object.keys(ROUTE_MANIFEST)) {
    const { total, chunks } = pageJsBytes(route);
    const budget = BUDGETS[route];
    const ok = total <= budget;
    console.log(
      `route-js-budget ${route}: ${total} bytes (${chunks} unique chunks) budget ${budget} ${ok ? "OK" : "FAIL"}`
    );
    if (!ok) failed = true;
  }
  if (failed) process.exit(1);
}

main();