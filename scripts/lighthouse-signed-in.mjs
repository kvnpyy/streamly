#!/usr/bin/env node
/**
 * Signed-in Lighthouse (audit harness). Requires built app + `next start`.
 * P0_TEST_BASE_URL, ROUND2_PERF_FAKE_INITIAL=1, STREAMLY_ADMIN_EMAILS for demo admin.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import lighthouse from "lighthouse";
import * as chromeLauncher from "chrome-launcher";
import {
  applyRound2Mocks,
  applyRound2SessionCookie,
  seedRound2Browser,
} from "./round2-mock-routes.mjs";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
if (!process.env.ROUND2_PERF_FAKE_INITIAL) {
  process.env.ROUND2_PERF_FAKE_INITIAL = "1";
}
const RUNS = Number(process.env.LH_RUNS ?? 3);
const EMAIL = process.env.LH_SIGN_IN_EMAIL ?? "demo-admin@streamly.test";
const PASSWORD = process.env.LH_SIGN_IN_PASSWORD ?? "TestPass123!";
const HERO_PATH =
  process.env.ROUND2_PERF_HERO_PATH?.trim() ||
  "/audit-fixtures/hero-poster-1280x1920.jpg";

const ROUTES = [
  { id: "home", path: "/app", expectPath: /^\/app\/?$/ },
  { id: "movies", path: "/app/movies", expectPath: /^\/app\/movies\/?$/ },
];

const PRESETS = [
  {
    name: "mobile",
    width: 390,
    height: 844,
    formFactor: "mobile",
    throttling: {
      rttMs: 150,
      throughputKbps: 1638.4,
      cpuSlowdownMultiplier: 4,
    },
  },
  {
    name: "desktop",
    width: 1440,
    height: 900,
    formFactor: "desktop",
    throttling: {
      rttMs: 40,
      throughputKbps: 10240,
      cpuSlowdownMultiplier: 1,
    },
  },
];

function median(nums) {
  const s = [...nums].filter((n) => typeof n === "number" && !Number.isNaN(n));
  if (s.length === 0) return NaN;
  s.sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

async function hasStreamlySession(page) {
  return page.evaluate(async () => {
    const r = await fetch("/api/auth/session", { cache: "no-store" });
    const s = await r.json();
    return Boolean(s?.user?.email);
  });
}

async function loginInContext(page) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  if (await hasStreamlySession(page)) {
    await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 120_000 });
    assertAppUrl(page.url(), ROUTES[0].expectPath);
    return;
  }
  await page
    .getByText(/Checking .+ account/, { exact: false })
    .waitFor({ state: "hidden", timeout: 60_000 })
    .catch(() => {});
  const streamForm = page.locator("form").filter({
    has: page.locator('input[autocomplete="current-password"]'),
  });
  await streamForm.locator('input[autocomplete="email"]').fill(EMAIL);
  await streamForm.locator('input[autocomplete="current-password"]').fill(PASSWORD);
  await streamForm
    .getByRole("button", { name: "Sign in", exact: true })
    .click();
  for (let i = 0; i < 60; i++) {
    const ok = await page.evaluate(async () => {
      const r = await fetch("/api/auth/session", { cache: "no-store" });
      const s = await r.json();
      return Boolean(s?.user?.email);
    });
    if (ok) break;
    await page.waitForTimeout(500);
  }
  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 120_000 });
  assertAppUrl(page.url(), ROUTES[0].expectPath);
}

function assertAppUrl(url, expectPath) {
  const u = new URL(url);
  if (u.pathname.startsWith("/login")) {
    throw new Error(`Lighthouse landed on /login instead of app route (${url})`);
  }
  if (!expectPath.test(u.pathname)) {
    throw new Error(`Unexpected path ${u.pathname} (wanted ${expectPath})`);
  }
}

async function runLighthouse(url, preset, port) {
  const result = await lighthouse(url, {
    port,
    logLevel: "error",
    output: "json",
    onlyCategories: ["performance"],
    disableStorageReset: true,
    formFactor: preset.formFactor,
    screenEmulation: {
      mobile: preset.formFactor === "mobile",
      width: preset.width,
      height: preset.height,
      deviceScaleFactor: preset.formFactor === "mobile" ? 3 : 1,
      disabled: false,
    },
    throttling: preset.throttling,
  });
  const audit = result?.lhr;
  if (!audit?.categories?.performance?.score) {
    throw new Error("Lighthouse returned no performance score");
  }
  const lcpItems =
    audit.audits["largest-contentful-paint-element"]?.details?.items ?? [];
  const lcpNode = lcpItems[0]?.node;
  const lcpLabel =
    lcpNode?.snippet?.trim() ||
    lcpNode?.selector ||
    lcpItems[0]?.items?.[0]?.node?.snippet?.trim?.() ||
    audit.audits["largest-contentful-paint-element"]?.description?.slice(0, 120) ||
    "unknown";
  return {
    performance: audit.categories.performance.score * 100,
    lcp: audit.audits["largest-contentful-paint"].numericValue,
    cls: audit.audits["cumulative-layout-shift"].numericValue,
    lcpElement: String(lcpLabel).slice(0, 200),
  };
}

async function main() {
  const chrome = await chromeLauncher.launch({
    chromeFlags: ["--headless", "--no-sandbox", "--disable-gpu"],
  });
  const browser = await chromium.connectOverCDP(
    `http://127.0.0.1:${chrome.port}`
  );
  const context = await browser.newContext();
  await applyRound2SessionCookie(context, BASE);
  await applyRound2Mocks(context, { sourcesMode: true });
  const page = await context.newPage();
  await seedRound2Browser(page);
  await loginInContext(page);

  console.log(`lighthouse-signed-in BASE=${BASE} hero=${HERO_PATH}`);
  const table = [];

  for (const preset of PRESETS) {
    for (const route of ROUTES) {
      const runs = [];
      for (let i = 0; i < RUNS; i++) {
        await page.setViewportSize({ width: preset.width, height: preset.height });
        await page.goto(`${BASE}${route.path}`, {
          waitUntil: "load",
          timeout: 120_000,
        });
        await page.waitForTimeout(2_000);
        assertAppUrl(page.url(), route.expectPath);
        if (route.id === "home") {
          await page.waitForSelector("[data-sources-home-server-preview]", {
            timeout: 60_000,
          });
        }
        const m = await runLighthouse(page.url(), preset, chrome.port);
        runs.push(m);
        console.log(
          `${route.id} ${preset.name} run ${i + 1}: score=${m.performance.toFixed(0)} LCP=${(m.lcp / 1000).toFixed(2)}s CLS=${m.cls.toFixed(3)} LCP_el=${m.lcpElement}`
        );
      }
      const row = {
        route: route.id,
        preset: preset.name,
        score: median(runs.map((r) => r.performance)),
        lcpMs: median(runs.map((r) => r.lcp)),
        cls: median(runs.map((r) => r.cls)),
        lcpElement: runs[runs.length - 1]?.lcpElement ?? "",
      };
      table.push(row);
      console.log(
        `${route.id} ${preset.name} MEDIAN: score=${row.score.toFixed(0)} LCP=${(row.lcpMs / 1000).toFixed(2)}s CLS=${row.cls.toFixed(3)}`
      );
    }
  }

  const outPath = path.join(
    root,
    "docs/ui-audit-screenshots/lighthouse-signed-in.json"
  );
  writeFileSync(
    outPath,
    `${JSON.stringify({ capturedAt: new Date().toISOString(), base: BASE, hero: HERO_PATH, rows: table }, null, 2)}\n`
  );
  console.log(`wrote ${outPath}`);
  await browser.close();
  await chrome.kill();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});