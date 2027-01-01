#!/usr/bin/env node
/**
 * Kevin shift-left checks for PR #52 round 2 (requires built app + next start).
 * Set P0_TEST_BASE_URL or let this script start the server on UI_AUDIT_PORT.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const PORT = Number(process.env.UI_AUDIT_PORT ?? 3014);
const origin = process.env.P0_TEST_BASE_URL ?? `http://127.0.0.1:${PORT}`;

function runNode(script) {
  return new Promise((resolve, reject) => {
    const child = spawn("node", [script], {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, P0_TEST_BASE_URL: origin },
    });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${script} exited ${code}`))
    );
  });
}

function runNpm(script, args = []) {
  return new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", script, ...args], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`npm run ${script} exited ${code}`))
    );
  });
}

async function waitForOrigin(url, attempts = 60) {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(url, { redirect: "manual" });
      if (r.status > 0 && r.status < 600) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  let server;
  if (!process.env.P0_TEST_BASE_URL) {
    if (!process.env.SKIP_ROUND2_BUILD) {
      await runNpm("build");
    }
    server = spawn("npm", ["run", "start"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PORT: String(PORT) },
    });
    server.stdout?.on("data", (c) => process.stdout.write(c));
    server.stderr?.on("data", (c) => process.stderr.write(c));
    await waitForOrigin(origin);
  }

  try {
    await runNpm("test", [
      "--",
      "src/lib/search-sources-total.test.ts",
      "src/lib/stream-sources/genre-shelf-catalog.test.ts",
      "src/lib/catalog-episode-display.test.ts",
      "src/lib/vod-metadata/tmdb-enrich-episodes.test.ts",
      "src/components/sources/CatalogSimilarImdbShelf.test.tsx",
    ]);
    await runNode("scripts/round2-search-results.mjs");
    await runNode("scripts/round2-genre-distinct.mjs");
    await runNode("scripts/ui-audit-tv-navigation.mjs");
    await runNode("scripts/round2-home-sections.mjs");
    await runNode("scripts/round2-admin-console.mjs");
    await runNode("scripts/round2-cls.mjs");
    console.log("All round2 checks passed");
  } finally {
    if (server) {
      server.kill("SIGTERM");
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});