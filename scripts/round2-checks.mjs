#!/usr/bin/env node
/**
 * Kevin shift-left checks for PR #52 round 2 (requires built app + next start).
 * Set P0_TEST_BASE_URL or let this script start the server on UI_AUDIT_PORT.
 * ROUND2_CAPTURE_FILE=path — append pass/fail per step; ROUND2_CONTINUE=1 — do not exit early.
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
  "src/lib/catalog-episode-airdate.shift-left.test.ts",
  "src/app/api/admin/me/admin-nonadmin.shift-left.test.ts",
  "src/lib/search-sources-total.test.ts",
  "src/lib/stream-sources/genre-shelf-catalog.test.ts",
  "src/lib/catalog-episode-display.test.ts",
  "src/lib/vod-metadata/tmdb-enrich-episodes.test.ts",
  "src/components/sources/CatalogSimilarImdbShelf.test.tsx",
  "src/lib/tv-catalog-spatial-keydown.test.ts",
  "src/lib/catalog-sources-playback-recent.test.ts",
  "src/lib/vod-metadata/metadata-episodes-cache.shift-left.test.ts",
  "src/lib/stream-sources/embed-events.test.ts",
  "src/lib/stream-sources/embed-fallback.test.ts",
  "src/components/player/player-embed-surface.shift-left.test.ts",
  "src/lib/use-effect-count.shift-left.test.ts",
  "src/lib/stream-sources/embed-challenged-browser.shift-left.test.ts",
  "src/lib/sources-home-shift-left.test.ts",
  "src/lib/catalog-detail-tv-nav.shift-left.test.ts",
  "src/lib/catalog-continue-movie-started.shift-left.test.ts",
  "src/lib/tmdb-image-size.test.ts",
  "src/lib/app-shell-scroll.shift-left.test.ts",
  "src/lib/app-scroll-restore.shift-left.test.ts",
  "src/hooks/use-live-discovery-epg.stable-deps.shift-left.test.ts",
  "src/lib/catalog-hero-image.preload.shift-left.test.ts",
  "src/lib/cloud-prefs-ready.shift-left.test.ts",
  "src/lib/favorites-sync-bootstrap.shift-left.test.ts",
  "src/lib/catalog-personal-rows.test.ts",
  "src/lib/server-only-no-store-import.shift-left.test.ts",
  "src/lib/sources-home-initial.integration.shift-left.test.ts",
  "src/lib/catalog-only-browse.shift-left.test.ts",
  "src/lib/app-shell-no-creds-view.test.ts",
  "src/app/app/search/search-catalog-only-null-creds.test.tsx",
  "src/lib/creds-non-null-assertion.shift-left.test.ts",
  "src/app/app/home-tv-sources-ssr.shift-left.test.ts",
  "src/app/app/home-no-provider-secrets.shift-left.test.ts",
  "src/lib/no-css-has-selector.shift-left.test.ts",
  "src/app/app/home-desktop-sources-first-paint.shift-left.test.ts",
  "src/lib/browse-account-key.test.ts",
  "src/lib/resolve-provider-creds-input.test.ts",
  "src/components/ProviderAccountsPanel.m3u.test.tsx",
  "src/components/tv/TvSimpleSettings.m3u.test.tsx",
  "src/components/tv/TvSimpleSettings.spatial.test.tsx",
  "src/components/settings/WebSettingsPage.desktop-nav.shift-left.test.ts",
  "src/lib/tv-settings-focus.test.ts",
];

const playwrightSteps = [
  { name: "round2-search-results", script: "scripts/round2-search-results.mjs" },
  { name: "round2-genre-distinct", script: "scripts/round2-genre-distinct.mjs" },
  { name: "ui-audit-tv-navigation", script: "scripts/ui-audit-tv-navigation.mjs" },
  { name: "round2-tv-search-nav", script: "scripts/round2-tv-search-nav.mjs" },
  { name: "round2-topbar-scroll", script: "scripts/round2-topbar-scroll.mjs" },
  { name: "round2-document-scroll", script: "scripts/round2-document-scroll.mjs" },
  { name: "round2-home-sections", script: "scripts/round2-home-sections.mjs" },
  {
    name: "round2-sources-provider-pages",
    script: "scripts/round2-sources-provider-pages.mjs",
  },
  { name: "round2-home-navigation", script: "scripts/round2-home-navigation.mjs" },
  { name: "round2-admin-console", script: "scripts/round2-admin-console.mjs" },
  { name: "round2-cls", script: "scripts/round2-cls.mjs" },
  {
    name: "round2-empty-personal-rows",
    script: "scripts/round2-empty-personal-rows.mjs",
  },
  { name: "round2-hero-preload", script: "scripts/round2-hero-preload.mjs" },
  {
    name: "home-sources-no-duplicate-featured",
    script: "scripts/home-sources-no-duplicate-featured.mjs",
  },
  {
    name: "series-detail-mobile-scroll",
    script: "scripts/series-detail-mobile-scroll.mjs",
  },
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
      const s = String(c);
      out += s;
      process.stdout.write(s);
    });
    child.stderr?.on("data", (c) => {
      const s = String(c);
      out += s;
      process.stderr.write(s);
    });
    child.on("exit", (code) => {
      if (code === 0) {
        log(`[PASS] ${name}`);
        resolve({ ok: true });
      } else {
        log(`[FAIL] ${name} (exit ${code})`);
        if (captureFile && out.trim()) {
          appendFileSync(captureFile, `--- ${name} output ---\n${out}\n`);
        }
        resolve({ ok: false });
      }
    });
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
  if (captureFile) {
    writeFileSync(
      captureFile,
      `# round2-checks capture\n# cwd: ${root}\n# date: ${new Date().toISOString()}\n# origin: ${origin}\n\n`
    );
  }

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

  const results = [];
  try {
    const vitest = await runCapture(
      "vitest-round2-unit",
      "npm",
      ["run", "test", "--", ...vitestFiles],
      { P0_TEST_BASE_URL: origin }
    );
    results.push(vitest.ok);

    for (const step of playwrightSteps) {
      const r = await runCapture(step.name, "node", [step.script], {
        P0_TEST_BASE_URL: origin,
        ...(step.env ?? {}),
      });
      results.push(r.ok);
    }

    const passed = results.filter(Boolean).length;
    const failed = results.length - passed;
    log(`\nSummary: ${passed} passed, ${failed} failed (${results.length} steps)`);

    if (failed === 0) {
      log("All round2 checks passed");
    } else if (!continueOnFail) {
      process.exit(1);
    }
  } finally {
    if (server) server.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});