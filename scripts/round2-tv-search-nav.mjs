#!/usr/bin/env node
/**
 * TV search D-pad reachability (Samsung Tizen UA, 1920×1080).
 */
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";
import {
  MOCK_LIVE_CATEGORIES,
  MOCK_VOD_CATEGORIES,
} from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const SAMSUNG_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";

async function activeMatches(page, selector) {
  return page.evaluate((sel) => {
    const el = document.activeElement;
    return Boolean(el?.matches(sel) || el?.closest(sel));
  }, selector);
}

async function pressUntilChromeSearch(page, max = 14) {
  for (let i = 0; i < max; i++) {
    if (await activeMatches(page, "[data-tv-nav-search]")) return true;
    await page.keyboard.press("ArrowUp");
    await page.waitForTimeout(140);
  }
  return activeMatches(page, "[data-tv-nav-search]");
}

async function focusFirstContentCard(page) {
  await page.waitForSelector("[data-tv-content-root]", { timeout: 20_000 });
  await page.waitForSelector(
    "[data-tv-content-root] [data-tv-card-root]:not([data-tv-nav-search])",
    { timeout: 25_000 }
  );
  return page.evaluate(() => {
    const content = document.querySelector("[data-tv-content-root]");
    if (!content) return false;
    const chrome = document.querySelector("[data-tv-chrome-bar]");
    const cards = [
      ...content.querySelectorAll(
        "[data-tv-card-root]:not([data-tv-nav-search])"
      ),
    ].filter((el) => !chrome?.contains(el));
    const card = cards[0];
    if (!card) return false;
    card.focus({ preventScroll: true });
    return Boolean(document.activeElement?.closest("[data-tv-card-root]"));
  });
}

async function wireIptvSlimCatalog(page) {
  await page.route("**/api/vod/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: MOCK_VOD_CATEGORIES,
        countByCategoryId: Object.fromEntries(
          MOCK_VOD_CATEGORIES.map((c) => [c.category_id, 12])
        ),
      }),
    });
  });
  await page.route("**/api/series/catalog**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: MOCK_VOD_CATEGORIES,
        countByCategoryId: Object.fromEntries(
          MOCK_VOD_CATEGORIES.map((c) => [c.category_id, 8])
        ),
      }),
    });
  });
  await page.route("**/api/live/catalog**", async (route) => {
    const url = route.request().url();
    if (url.includes("channels") || url.includes("search")) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: MOCK_LIVE_CATEGORIES,
        streams: [],
      }),
    });
  });
}

async function tvContext(browser, { sourcesMode = true } = {}) {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: SAMSUNG_UA,
  });
  const page = await context.newPage();
  await seedRound2Browser(page, { tv: true });
  await page.addInitScript(() => {
    try {
      sessionStorage.setItem(
        "iptv-auth-bridge-v1",
        JSON.stringify({
          creds: {
            server: "http://mock-panel.local",
            username: "demo",
            password: "demo",
          },
          account: {
            user_info: { status: "Active", max_connections: "1", is_trial: "0" },
            server_info: { time_now: "2026-06-13" },
          },
          at: Date.now(),
        })
      );
    } catch {
      /* noop */
    }
  });
  await applyRound2Mocks(page, { sourcesMode });
  if (!sourcesMode) await wireIptvSlimCatalog(page);
  return { context, page };
}

async function testSubPageReach(path, label) {
  const browser = await chromium.launch();
  const { context, page } = await tvContext(browser, { sourcesMode: false });
  try {
    await page.goto(`${BASE}${path}`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-tv-nav-search]", { timeout: 20_000 });
    await page.waitForTimeout(2200);
    const focused = await focusFirstContentCard(page);
    if (!focused) {
      console.error(`${label}: could not focus content card`);
      process.exit(1);
    }
    const ok = await pressUntilChromeSearch(page);
    if (!ok) {
      console.error(`${label}: ArrowUp from content did not reach Search`);
      process.exit(1);
    }
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/app\/search/, { timeout: 8000 });
    const inputFocused = await page
      .waitForFunction(
        () => document.activeElement?.id === "tv-search-page-input",
        { timeout: 6000 }
      )
      .then(() => true)
      .catch(() => false);
    if (!inputFocused) {
      console.error(`${label}: search input not focused after Enter`);
      process.exit(1);
    }
    await page.goBack({ waitUntil: "domcontentloaded" });
    await page.waitForURL(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\?.*)?$`), {
      timeout: 8000,
    });
    const restored = await page
      .waitForFunction(
        () => document.activeElement?.closest("[data-tv-nav-search]"),
        { timeout: 6000 }
      )
      .then(() => true)
      .catch(() => false);
    if (!restored) {
      console.error(`${label}: Back did not restore focus to Search`);
      process.exit(1);
    }
    console.log(`${label} OK`);
  } finally {
    await context.close();
    await browser.close();
  }
}

async function testSourcesHome() {
  const browser = await chromium.launch();
  const { context, page } = await tvContext(browser, { sourcesMode: true });
  try {
    await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-tv-nav-search]", { timeout: 25_000 });
    await page.waitForTimeout(4200);
    const focused = await focusFirstContentCard(page);
    if (!focused) {
      console.error("Sources home: could not focus content card");
      process.exit(1);
    }
    const ok = await pressUntilChromeSearch(page);
    if (!ok) {
      console.error("Sources home: ArrowUp did not reach Search");
      process.exit(1);
    }
    await page.screenshot({
      path: "docs/ui-audit-screenshots/tv-sources-home-search-focused-1920.png",
    });
    console.log("Sources home search focus OK");
  } finally {
    await context.close();
    await browser.close();
  }
}

async function testProviderHub() {
  const browser = await chromium.launch();
  const { context, page } = await tvContext(browser, { sourcesMode: false });
  try {
    await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
    await page.waitForTimeout(2800);
    await page.locator(".tv-main-hub__grid [data-tv-card-root]").first().waitFor({
      timeout: 12_000,
    });
  await page.evaluate(() => {
      document
        .querySelector('.tv-main-hub__grid a[href="/app/live"]')
        ?.focus({ preventScroll: true });
    });
    let reached = false;
    const sequence = [
      "ArrowRight",
      "ArrowDown",
      "ArrowRight",
      "ArrowDown",
      "ArrowLeft",
      "ArrowUp",
      "ArrowRight",
      "ArrowRight",
    ];
    for (const key of sequence) {
      if (await activeMatches(page, 'a[href="/app/search"]')) {
        reached = true;
        break;
      }
      await page.keyboard.press(key);
      await page.waitForTimeout(140);
    }
    reached =
      reached || (await activeMatches(page, 'a[href="/app/search"]'));
    if (!reached) {
      console.error("Provider hub: D-pad did not reach Search tile");
      process.exit(1);
    }
    await page.keyboard.press("Enter");
    await page.waitForURL(/\/app\/search/, { timeout: 8000 });
    console.log("Provider hub search tile OK");
  } finally {
    await context.close();
    await browser.close();
  }
}

async function main() {
  await testSubPageReach("/app/movies", "movies");
  await testSubPageReach("/app/series", "series");
  await testSubPageReach("/app/live", "live");
  await testSourcesHome();
  await testProviderHub();
  console.log("round2-tv-search-nav OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});