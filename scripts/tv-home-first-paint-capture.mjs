#!/usr/bin/env node
/**
 * Capture TV (1920px) home first paint vs settled UI for /app with Tizen UA.
 * Usage: P0_TEST_BASE_URL=http://127.0.0.1:3000 node scripts/tv-home-first-paint-capture.mjs [out-dir]
 */
import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const SAMSUNG_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir =
  process.argv[2] ??
  "/opt/cursor/artifacts/tv-home-first-paint";

async function capture(label) {
  mkdirSync(outDir, { recursive: true });
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: SAMSUNG_UA,
    deviceScaleFactor: 1,
  });
  const page = await context.newPage();
  await seedRound2Browser(page);
  await applyRound2Mocks(context);

  await page.goto(`${BASE}/app`, { waitUntil: "commit" });
  await page.waitForTimeout(80);
  const firstPath = path.join(outDir, `${label}-first-paint-1920.png`);
  await page.screenshot({ path: firstPath, fullPage: false });

  await page.waitForSelector('[data-home-section="trending-movies"]', {
    timeout: 15_000,
  });
  await page.waitForTimeout(400);
  const finalPath = path.join(outDir, `${label}-final-1920.png`);
  await page.screenshot({ path: finalPath, fullPage: false });

  const firstHtml = await page.evaluate(() => document.body.innerText.slice(0, 500));
  const hasLegacy =
    (await page.locator("text=Your library").count()) > 0 ||
    (await page.locator(".tv-main-hub").count()) > 0;
  writeFileSync(
    path.join(outDir, `${label}-meta.json`),
    JSON.stringify({ firstPath, finalPath, firstTextSample: firstHtml, hasLegacyOnScreen: hasLegacy }, null, 2)
  );

  await browser.close();
  console.log(`${label} first: ${firstPath}`);
  console.log(`${label} final: ${finalPath}`);
}

const label = process.argv[3] ?? process.env.TV_HOME_CAPTURE_LABEL ?? "after-fix";
capture(label).catch((e) => {
  console.error(e);
  process.exit(1);
});