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

async function assertSearchFocusSettled(page, label, backKind) {
  await page.waitForTimeout(1500);
  const afterWait = await page.evaluate(() =>
    Boolean(document.activeElement?.closest("[data-tv-nav-search]"))
  );
  if (!afterWait) {
    console.error(
      `${label}: ${backKind} — Search not focused after 1500ms settle`
    );
    process.exit(1);
  }
  const stable = await page.evaluate(async () => {
    const focused = () =>
      Boolean(document.activeElement?.closest("[data-tv-nav-search]"));
    if (!focused()) return false;
    await new Promise((r) => setTimeout(r, 400));
    return focused();
  });
  if (!stable) {
    console.error(
      `${label}: ${backKind} — Search focus did not stay after movement settled`
    );
    process.exit(1);
  }
}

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
    await assertSearchFocusSettled(page, label, "history Back");

    await page.keyboard.press("Enter");
    await page.waitForURL(/\/app\/search/, { timeout: 8000 });
    await page.locator(".tv-sub-nav__back").click();
    await page.waitForURL(new RegExp(`${path.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(\\?.*)?$`), {
      timeout: 8000,
    });
    await assertSearchFocusSettled(page, label, "on-screen Back");

    console.log(`${label} OK`);
  } finally {
    await context.close();
    await browser.close();
  }
}

async function assertSourcesHomeHeroPlayFocused(page, label) {
  await page.waitForTimeout(1500);
  const ok = await page.evaluate(() => {
    const chrome = document.querySelector("[data-tv-chrome-bar]");
    const active = document.activeElement;
    if (!active || (chrome && chrome.contains(active))) return false;
    const content = document.querySelector("[data-tv-content-root]");
    if (!content || !content.contains(active)) return false;
    const play =
      content.querySelector("button[data-tv-card-root]") ||
      content.querySelector('a[data-tv-card-root].btn-brand');
    return play === active || (play && play.contains(active));
  });
  if (!ok) {
    console.error(`${label}: initial focus is not hero Play`);
    process.exit(1);
  }
  const stable = await page.evaluate(async () => {
    const check = () => {
      const chrome = document.querySelector("[data-tv-chrome-bar]");
      const active = document.activeElement;
      if (!active || (chrome && chrome.contains(active))) return false;
      const content = document.querySelector("[data-tv-content-root]");
      const play =
        content?.querySelector("button[data-tv-card-root]") ||
        content?.querySelector('a[data-tv-card-root].btn-brand');
      return play === active || Boolean(play && play.contains(active));
    };
    if (!check()) return false;
    await new Promise((r) => setTimeout(r, 400));
    return check();
  });
  if (!stable) {
    console.error(`${label}: hero Play focus did not stay settled`);
    process.exit(1);
  }
}

async function testSourcesHome() {
  const browser = await chromium.launch();
  const { context, page } = await tvContext(browser, { sourcesMode: true });
  try {
    await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-tv-nav-search]", { timeout: 25_000 });
    await page.waitForSelector(
      "[data-tv-content-root] button[data-tv-card-root], [data-tv-content-root] a.btn-brand[data-tv-card-root]",
      { timeout: 25_000 }
    );
    await assertSourcesHomeHeroPlayFocused(page, "Sources home first visit");

    await page.goto(`${BASE}/app/movies`, { waitUntil: "domcontentloaded" });
    await page.waitForSelector(".tv-sub-nav__back", { timeout: 20_000 });
    await page.locator(".tv-sub-nav__back").click();
    await page.waitForURL(/\/app(\?.*)?$/, { timeout: 8000 });
    await page.waitForSelector("[data-tv-nav-search]", { timeout: 15_000 });
    await assertSourcesHomeHeroPlayFocused(page, "Sources home via Movies Home");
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

async function testSourcesChromeHiddenOnDesktop() {
  const viewports = [
    { width: 1440, height: 900, name: "desktop 1440" },
    { width: 390, height: 844, name: "mobile 390" },
  ];
  for (const vp of viewports) {
    const browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    });
    const page = await context.newPage();
    await seedRound2Browser(page, { tv: false });
    await applyRound2Mocks(page, { sourcesMode: true });
    try {
      await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2800);
      const count = await page.locator(".tv-sources-home-chrome").count();
      if (count !== 0) {
        console.error(
          `${vp.name}: SourcesTvHomeChrome should not render (${count} found)`
        );
        process.exit(1);
      }
      console.log(`${vp.name}: no TV sources chrome OK`);
    } finally {
      await context.close();
      await browser.close();
    }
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
    await page.goBack({ waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/app(\?.*)?$/, { timeout: 8000 });
    await assertSearchFocusSettled(page, "provider hub", "history Back");
    console.log("Provider hub search tile OK");
  } finally {
    await context.close();
    await browser.close();
  }
}

async function main() {
  await testSourcesChromeHiddenOnDesktop();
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