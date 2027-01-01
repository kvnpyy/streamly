#!/usr/bin/env node
import { chromium } from "playwright";
import {
  applyRound2Mocks,
  applyRound2SessionCookie,
  seedRound2Browser,
} from "./round2-mock-routes.mjs";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function assertFirstPaint(page, label) {
  await page.goto(`${BASE}/app`, { waitUntil: "commit" });
  await page.waitForTimeout(60);
  const legacy = await page.locator("text=Your library").count();
  const redesign = await page.locator('[data-home-section="trending-movies"]').count();
  const serverPreview = await page.locator("[data-sources-home-server-preview]").count();
  const shellSpinner = await page.locator(".animate-spin").count();
  const okSources =
    redesign > 0 || serverPreview > 0 || shellSpinner > 0;
  if (legacy > 0 || !okSources) {
    console.error(`${label} FAIL`, {
      legacy,
      redesign,
      serverPreview,
      shellSpinner,
    });
    process.exit(1);
  }
  console.log(`${label} OK`, { redesign, serverPreview, shellSpinner });
}

async function main() {
  const browser = await chromium.launch();
  const mobile = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: IPHONE_UA,
  });
  const mobilePage = await mobile.newPage();
  await applyRound2SessionCookie(mobile, BASE);
  await seedRound2Browser(mobilePage);
  await applyRound2Mocks(mobile);
  await assertFirstPaint(mobilePage, "home-sources-first-paint mobile-390");

  const desktop = await browser.newContext({
    viewport: { width: 1440, height: 900 },
    userAgent: DESKTOP_UA,
  });
  const desktopPage = await desktop.newPage();
  await applyRound2SessionCookie(desktop, BASE);
  await seedRound2Browser(desktopPage);
  await applyRound2Mocks(desktop);
  await assertFirstPaint(desktopPage, "home-sources-first-paint desktop-1440");

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});