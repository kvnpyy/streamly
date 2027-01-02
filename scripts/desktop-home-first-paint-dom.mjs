#!/usr/bin/env node
import { chromium } from "playwright";
import {
  applyRound2Mocks,
  applyRound2SessionCookie,
  seedRound2Browser,
} from "./round2-mock-routes.mjs";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    userAgent: IPHONE_UA,
  });
  const page = await context.newPage();
  await applyRound2SessionCookie(context, BASE);
  await seedRound2Browser(page);
  await applyRound2Mocks(context);
  await page.goto(`${BASE}/app`, { waitUntil: "commit" });
  await page.waitForTimeout(60);
  const legacy = await page.locator("text=Your library").count();
  const redesign = await page.locator('[data-home-section="trending-movies"]').count();
  const serverPreview = await page.locator("[data-sources-home-server-preview]").count();
  const shellSpinner = await page.locator(".animate-spin").count();
  const okSources =
    redesign > 0 || serverPreview > 0 || shellSpinner > 0;
  if (legacy > 0 || !okSources) {
    console.error("Desktop first paint still legacy or missing Sources shelves", {
      legacy,
      redesign,
      serverPreview,
      shellSpinner,
    });
    process.exit(1);
  }
  console.log("desktop-home-first-paint-dom OK", {
    redesign,
    serverPreview,
    shellSpinner,
  });
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});