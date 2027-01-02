#!/usr/bin/env node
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

const ROUTES = [
  { id: "home", path: "/app" },
  { id: "movies", path: "/app/movies" },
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
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

async function runLighthouse(url, preset, port) {
  const result = await lighthouse(url, {
    port,
    logLevel: "error",
    output: "json",
    onlyCategories: ["performance"],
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
  if (!audit) throw new Error("Lighthouse returned no report");
  return {
    performance: audit.categories.performance.score * 100,
    lcp: audit.audits["largest-contentful-paint"].numericValue,
    fcp: audit.audits["first-contentful-paint"].numericValue,
    tbt: audit.audits["total-blocking-time"].numericValue,
    si: audit.audits["speed-index"].numericValue,
    cls: audit.audits["cumulative-layout-shift"].numericValue,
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
  await applyRound2Mocks(context);
  const page = await context.newPage();
  await seedRound2Browser(page);
  const rows = [];
  for (const preset of PRESETS) {
    for (const route of ROUTES) {
      const scores = [];
      const metrics = [];
      for (let i = 0; i < RUNS; i++) {
        await page.setViewportSize({ width: preset.width, height: preset.height });
        await page.goto(`${BASE}${route.path}`, {
          waitUntil: "load",
          timeout: 90_000,
        });
        await page.waitForTimeout(2_800);
        const m = await runLighthouse(
          page.url(),
          preset,
          chrome.port
        );
        scores.push(m.performance);
        metrics.push(m);
        console.log(
          `${route.id} ${preset.name} run ${i + 1}: perf=${m.performance.toFixed(0)} LCP=${(m.lcp / 1000).toFixed(2)}s TBT=${m.tbt.toFixed(0)} CLS=${m.cls.toFixed(3)}`
        );
      }
      const med = median(scores);
      const pick = (key) => median(metrics.map((x) => x[key]));
      rows.push({
        route: route.id,
        preset: preset.name,
        perfMedian: med,
        lcpMs: pick("lcp"),
        fcpMs: pick("fcp"),
        tbtMs: pick("tbt"),
        siMs: pick("si"),
        cls: pick("cls"),
      });
      const minMobile =
        Number(process.env.LH_MOBILE_MIN_PERF ?? 0) || 0;
      if (preset.name === "mobile" && minMobile > 0 && med < minMobile) {
        console.error(
          `lighthouse-mobile-sources FAIL ${route.id} mobile median ${med.toFixed(0)} < ${minMobile}`
        );
        process.exitCode = 1;
      }
    }
  }

  const outPath = path.join(
    root,
    "docs/ui-audit-screenshots/lighthouse-mobile-sources.json"
  );
  writeFileSync(outPath, `${JSON.stringify({ capturedAt: new Date().toISOString(), rows }, null, 2)}\n`);
  await browser.close();
  await chrome.kill();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});