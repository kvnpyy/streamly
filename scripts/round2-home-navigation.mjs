#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

const viewports = [
  { name: "desktop", width: 1440, height: 900 },
  { name: "mobile", width: 390, height: 844 },
  { name: "tv", width: 1920, height: 1080, tvUa: true },
];

async function assertHomeNavigation(page, label) {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });

  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(3500);
  await page
    .locator('[data-home-section="trending-movies"] a[href*="/app/movies/"]')
    .first()
    .waitFor({ timeout: 20_000 });

  const card = page
    .locator('[data-home-section="trending-movies"] a[href*="/app/movies/tt"]')
    .first();
  const cardHref = await card.getAttribute("href");
  await card.click({ timeout: 15_000 });
  await page.waitForURL(/\/app\/movies\/tt/, { timeout: 15_000 });
  if (!page.url().includes(cardHref ?? "tt")) {
    throw new Error(`${label}: card navigation landed on ${page.url()}`);
  }

  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(3000);
  await page
    .locator('[data-catalog-billboard-hero] a[href*="/app/movies/"]')
    .first()
    .waitFor({ timeout: 20_000 });
  const play = page
    .locator('[data-catalog-billboard-hero] a')
    .filter({ hasText: /^Play$/ })
    .first();
  const playHref = await play.getAttribute("href");
  await play.click({ timeout: 15_000 });
  await page.waitForURL(/\/app\/movies\//, { timeout: 15_000 });
  if (playHref && !page.url().includes(playHref.split("?")[0])) {
    throw new Error(`${label}: play navigation landed on ${page.url()}`);
  }

  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(2500);
  if (label === "mobile") {
    await page.getByRole("button", { name: /^Movies$/i }).click({ timeout: 15_000 });
  } else {
    const moviesNav = page
      .locator('nav a[href="/app/movies"], a[href="/app/movies"]')
      .filter({ visible: true })
      .first();
    await moviesNav.click({ timeout: 15_000 });
  }
  await page.waitForURL(/\/app\/movies\/?$/, { timeout: 15_000 });

  const react185 = errors.filter(
    (m) =>
      m.includes("185") ||
      m.includes("Maximum update depth") ||
      m.toLowerCase().includes("maximum update depth exceeded")
  );
  if (react185.length > 0) {
    console.error(`${label}: console errors`, react185);
    process.exit(1);
  }
  console.log(`round2-home-navigation OK ${label}`);
}

async function main() {
  const browser = await chromium.launch();
  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.tvUa
        ? { userAgent: "Mozilla/5.0 (SMART-TV) StreamlyAudit/1.0" }
        : {}),
    });
    const page = await context.newPage();
    await seedRound2Browser(page);
    await applyRound2Mocks(page);
    await assertHomeNavigation(page, vp.name);
    await context.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});