#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";
import { mockLiveStreams500 } from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function checkScrollingElement(page) {
  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(2500);
  const ok = await page.evaluate(() => {
    const el = document.scrollingElement;
    if (!el || el !== document.documentElement) {
      return { ok: false, reason: "scrolling-element", tag: el?.tagName };
    }
    window.scrollTo(0, 480);
    return { ok: window.scrollY >= 400, y: window.scrollY };
  });
  if (!ok.ok) {
    console.error("document scroll element check failed:", ok);
    process.exit(1);
  }
  console.log(`round2-document-scroll OK scrollingElement (scrollY=${ok.y})`);
}

async function checkPageDown(page) {
  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    window.scrollTo(0, 0);
    document.body.focus();
  });
  const before = await page.evaluate(() => window.scrollY);
  await page.keyboard.press("PageDown");
  await page.waitForTimeout(150);
  const after = await page.evaluate(() => window.scrollY);
  if (after < before + 40) {
    console.error("PageDown scroll check failed:", { before, after });
    process.exit(1);
  }
  console.log(`round2-document-scroll OK PageDown (scrollY=${after})`);
}

async function checkHomeBackScroll(page) {
  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(3500);
  await page
    .locator('[data-home-section="trending-movies"]')
    .waitFor({ timeout: 20_000 });
  await page.evaluate(() => {
    window.scrollTo(0, 1400);
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    window.scrollTo(0, 700);
  });
  await page.waitForTimeout(250);
  const mid = await page.evaluate(() => window.scrollY);
  const link = page
    .locator('[data-home-section="trending-movies"] a[href*="/app/movies/tt"]')
    .first();
  await link.click({ timeout: 15_000 });
  await page.waitForURL(/\/app\/movies\/tt/, { timeout: 15_000 });
  await page.waitForTimeout(600);
  await page.goBack({ waitUntil: "load" });
  await page.waitForTimeout(2500);
  const after = await page.evaluate(() => window.scrollY);
  if (mid < 550 || after < 550 || after > 900 || Math.abs(after - mid) > 220) {
    console.error("Home back-scroll (scroll-up) failed:", { mid, after });
    process.exit(1);
  }
  console.log(
    `round2-document-scroll OK home-back-scroll-up (mid=${mid}, after=${after})`
  );
}

async function checkMoviesBackScroll(page) {
  await page.goto(`${BASE}/app/movies`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(3500);
  await page.evaluate(() => window.scrollTo(0, 1400));
  await page.waitForTimeout(400);
  const before = await page.evaluate(() => window.scrollY);
  const link = page.locator('a[href*="/app/movies/tt"]').first();
  await link.click({ timeout: 15_000 });
  await page.waitForURL(/\/app\/movies\/tt/, { timeout: 15_000 });
  await page.waitForTimeout(600);
  await page.goBack({ waitUntil: "load" });
  await page.waitForTimeout(2500);
  const after = await page.evaluate(() => window.scrollY);
  if (after < 900 || before < 900) {
    console.error("Movies back-scroll failed:", { before, after });
    process.exit(1);
  }
  console.log(`round2-document-scroll OK movies-back (before=${before}, after=${after})`);
}

async function checkLiveVirtualList(browser) {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await seedRound2Browser(page);
  await applyRound2Mocks(page);
  const streams = mockLiveStreams500();
  await page.route("**/api/live/catalog/channels**", async (route) => {
    const url = new URL(route.request().url());
    const limit = Math.min(
      Number(url.searchParams.get("limit") || "240"),
      streams.length
    );
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ streams: streams.slice(0, limit) }),
    });
  });
  await page.route("**/api/live/catalog/search**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        matches: streams.slice(0, 120),
        scanPool: streams,
      }),
    });
  });
  await page.goto(`${BASE}/app/search?q=audit`, {
    waitUntil: "load",
    timeout: 60_000,
  });
  await page.getByText(/^Channels \(/i).waitFor({ timeout: 20_000 });
  await page.waitForTimeout(1500);
  const maxChannel = () =>
    page
      .locator("text=/AUDIT CHANNEL \\d+/i")
      .evaluateAll((nodes) => {
        const nums = nodes.map((n) => {
          const m = (n.textContent ?? "").match(/(\d+)/);
          return m ? Number(m[1]) : 0;
        });
        return nums.length ? Math.max(...nums) : 0;
      });
  const maxBefore = await maxChannel();
  await page.evaluate(() => window.scrollTo(0, 6000));
  await page.waitForTimeout(900);
  const scrollY = await page.evaluate(() => window.scrollY);
  const maxAfter = await maxChannel();
  if (scrollY < 800 || maxAfter < 20 || maxAfter <= maxBefore) {
    console.error("Live virtual list scroll failed:", {
      scrollY,
      maxBefore,
      maxAfter,
    });
    process.exit(1);
  }
  console.log(
    `round2-document-scroll OK live-virtual (scrollY=${scrollY}, maxCh=${maxAfter})`
  );
  await page.close();
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await seedRound2Browser(page);
  await applyRound2Mocks(page);

  await checkScrollingElement(page);
  await checkPageDown(page);
  await checkHomeBackScroll(page);
  await checkMoviesBackScroll(page);

  await page.goto(`${BASE}/app/movies`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(3000);
  await page.evaluate(() => {
    window.scrollTo(0, 1400);
  });
  await page.waitForTimeout(200);
  await page.evaluate(() => {
    window.scrollTo(0, 700);
  });
  await page.waitForTimeout(200);
  const midMovies = await page.evaluate(() => window.scrollY);
  const link2 = page.locator('a[href*="/app/movies/tt"]').first();
  await link2.click({ timeout: 15_000 });
  await page.waitForURL(/\/app\/movies\/tt/, { timeout: 15_000 });
  await page.waitForTimeout(600);
  await page.goBack({ waitUntil: "load" });
  await page.waitForTimeout(2500);
  const afterMovies = await page.evaluate(() => window.scrollY);
  if (
    midMovies < 550 ||
    afterMovies < 550 ||
    afterMovies > 900 ||
    Math.abs(afterMovies - midMovies) > 220
  ) {
    console.error("Movies back-scroll (scroll-up) failed:", {
      midMovies,
      afterMovies,
    });
    process.exit(1);
  }
  console.log(
    `round2-document-scroll OK movies-back-scroll-up (mid=${midMovies}, after=${afterMovies})`
  );
  await checkLiveVirtualList(browser);
  await page.close();

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});