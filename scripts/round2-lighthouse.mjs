#!/usr/bin/env node
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const outDir =
  process.env.ROUND2_LIGHTHOUSE_DIR ??
  path.join(root, "docs/ui-audit-screenshots/lighthouse");

async function loadLighthouse() {
  const lighthouse = (await import("lighthouse")).default;
  const chromeLauncher = await import("chrome-launcher");
  return { lighthouse, chromeLauncher };
}

function summarize(lhr) {
  return {
    performanceScore: lhr.categories.performance.score,
    lcpMs: lhr.audits["largest-contentful-paint"]?.numericValue ?? null,
    cls: lhr.audits["cumulative-layout-shift"]?.numericValue ?? null,
    fcpMs: lhr.audits["first-contentful-paint"]?.numericValue ?? null,
  };
}

async function main() {
  mkdirSync(outDir, { recursive: true });
  const { lighthouse, chromeLauncher } = await loadLighthouse();

  const chrome = await chromeLauncher.launch({
    chromeFlags: ["--headless=new", "--no-sandbox", "--disable-gpu"],
  });

  const browser = await chromium.connectOverCDP(`http://127.0.0.1:${chrome.port}`);
  const context =
    browser.contexts()[0] ?? (await browser.newContext({ viewport: { width: 390, height: 844 } }));

  await applyRound2Mocks(context);
  const page = await context.newPage();
  await seedRound2Browser(page);

  const pages = [
    { id: "home-sources", path: "/app" },
    { id: "movies-sources", path: "/app/movies" },
  ];

  const presets = [
    {
      name: "desktop",
      formFactor: "desktop",
      screenEmulation: {
        mobile: false,
        width: 1440,
        height: 900,
        deviceScaleFactor: 1,
        disabled: false,
      },
    },
    {
      name: "mobile",
      formFactor: "mobile",
      screenEmulation: {
        mobile: true,
        width: 390,
        height: 844,
        deviceScaleFactor: 2.625,
        disabled: false,
      },
    },
  ];

  const runs = [];

  for (const preset of presets) {
    for (const p of pages) {
      const url = `${BASE}${p.path}`;
      await page.setViewportSize({
        width: preset.screenEmulation.width,
        height: preset.screenEmulation.height,
      });
      await page.goto(url, { waitUntil: "networkidle", timeout: 90_000 }).catch(() => undefined);
      await page.waitForTimeout(2500);

      const { lhr } = await lighthouse(
        url,
        {
          port: chrome.port,
          logLevel: "error",
          output: "json",
          onlyCategories: ["performance"],
          formFactor: preset.formFactor,
          screenEmulation: preset.screenEmulation,
        },
        undefined
      );

      const summary = summarize(lhr);
      const file = path.join(outDir, `${p.id}-${preset.name}.json`);
      writeFileSync(file, JSON.stringify(lhr, null, 2));
      runs.push({ page: p.id, preset: preset.name, url, ...summary, file });
      console.log(
        `${p.id} ${preset.name}: perf=${(summary.performanceScore * 100).toFixed(0)} LCP=${(summary.lcpMs / 1000).toFixed(2)}s CLS=${summary.cls?.toFixed(3)}`
      );
    }
  }

  writeFileSync(
    path.join(outDir, "summary.json"),
    JSON.stringify({ capturedAt: new Date().toISOString(), base: BASE, runs }, null, 2)
  );

  await browser.close();
  await chrome.kill();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});