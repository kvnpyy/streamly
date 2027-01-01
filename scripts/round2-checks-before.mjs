#!/usr/bin/env node
/**
 * round2-checks variant for commit 21c3507: only source-level + Playwright checks
 * (no imports of modules that do not exist on that revision).
 */
import { spawn } from "node:child_process";
import { appendFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const PORT = Number(process.env.UI_AUDIT_PORT ?? 3014);
const origin = process.env.P0_TEST_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const captureFile = process.env.ROUND2_CAPTURE_FILE;
const continueOnFail = process.env.ROUND2_CONTINUE === "1";

const vitestFiles = [
  "src/app/app/search/search-catalog-total.shift-left.test.ts",
  "src/lib/stream-sources/catalog-genre-shelf-path.test.ts",
  "src/components/sources/CatalogSimilarImdbShelf.test.tsx",
  "src/lib/catalog-episode-airdate.shift-left.test.ts",
  "src/app/api/admin/me/admin-nonadmin.shift-left.test.ts",
];

const playwrightSteps = [
  { name: "round2-search-results", script: "scripts/round2-search-results.mjs" },
  { name: "ui-audit-tv-navigation", script: "scripts/ui-audit-tv-navigation.mjs" },
  { name: "round2-home-sections", script: "scripts/round2-home-sections.mjs" },
  { name: "round2-admin-console", script: "scripts/round2-admin-console.mjs" },
  { name: "round2-cls", script: "scripts/round2-cls.mjs" },
];

function log(line) {
  const text = `${line}\n`;
  process.stdout.write(text);
  if (captureFile) appendFileSync(captureFile, text);
}

function runCapture(name, cmd, args, env = {}) {
  return new Promise((resolve) => {
    const child = spawn(cmd, args, {
      cwd: root,
      env: { ...process.env, ...env },
    });
    let out = "";
    child.stdout?.on("data", (c) => {
      out += String(c);
      process.stdout.write(c);
    });
    child.stderr?.on("data", (c) => {
      out += String(c);
      process.stderr.write(c);
    });
    child.on("exit", (code) => {
      if (code === 0) log(`[PASS] ${name}`);
      else {
        log(`[FAIL] ${name} (exit ${code})`);
        if (captureFile && out.trim()) {
          appendFileSync(captureFile, `--- ${name} output ---\n${out}\n`);
        }
      }
      resolve({ ok: code === 0 });
    });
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
  if (captureFile) {
    writeFileSync(
      captureFile,
      `# round2-checks BEFORE (21c3507)\n# cwd: ${root}\n# date: ${new Date().toISOString()}\n# origin: ${origin}\n\n`
    );
  }

  let server;
  if (!process.env.P0_TEST_BASE_URL) {
    if (!process.env.SKIP_ROUND2_BUILD) {
      await new Promise((resolve, reject) => {
        const child = spawn("npm", ["run", "build"], { cwd: root, stdio: "inherit" });
        child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error("build failed"))));
      });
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

  const results = [];
  try {
    results.push(
      (await runCapture("vitest-round2-shift-left", "npm", [
        "run",
        "test",
        "--",
        ...vitestFiles,
      ])).ok
    );
    for (const step of playwrightSteps) {
      results.push(
        (await runCapture(step.name, "node", [step.script], {
          P0_TEST_BASE_URL: origin,
        })).ok
      );
    }
    const failed = results.filter((r) => !r).length;
    log(`\nSummary: ${results.length - failed} passed, ${failed} failed (${results.length} steps)`);
    if (failed > 0 && !continueOnFail) process.exit(1);
  } finally {
    if (server) server.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});