#!/usr/bin/env node
/**
 * Mobile series detail must open at document scroll top with hero copy and season picker visible.
 * Run with P0_TEST_BASE_URL pointing at next start, or let the script build + start locally.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, devices } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";
import {
  MOCK_CREDS,
  mockAuditIptvSeriesInfo,
  mockCatalogMetadata,
  MOCK_TMDB_CAST,
} from "./ui-audit-fixtures.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const PORT = Number(process.env.UI_AUDIT_PORT ?? 3017);
const BASE = process.env.P0_TEST_BASE_URL ?? `http://127.0.0.1:${PORT}`;
const IPTV_SERIES_ID = 901;

const IPHONE = devices["iPhone 13 Pro"];
const TIZEN_UA =
  "Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 StreamlyAudit/1.0";

function normalizeBrowseServerUrl(url) {
  let u = url.trim();
  if (!u) return u;
  if (!/^https?:\/\//i.test(u)) u = `http://${u}`;
  return u.replace(/\/+$/, "");
}

function browseAccountKey(creds) {
  return `${normalizeBrowseServerUrl(creds.server).toLowerCase()}|${creds.username.trim()}`;
}

function seedIptvResumePrefs(accountKey) {
  const resumeStreamId = 9203;
  const resumeKey = `${accountKey}|series|${resumeStreamId}`;
  const focusKey = `${accountKey}|series|${IPTV_SERIES_ID}`;
  return {
    vodResumeSec: { [resumeKey]: 720 },
    seriesBrowseFocus: {
      [focusKey]: {
        season: "2",
        episodeId: String(resumeStreamId),
        at: Date.now(),
      },
    },
  };
}

async function wireIptvSeriesDetail(page) {
  await page.route("**/api/xtream**", async (route) => {
    const url = new URL(route.request().url());
    const action = url.searchParams.get("action");
    if (action === "get_series_info") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockAuditIptvSeriesInfo(IPTV_SERIES_ID)),
      });
      return;
    }
    if (action === "get_series") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ seasons: [] }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_info: { status: "Active" }, server_info: {} }),
    });
  });
  await page.route("**/api/series/items**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total: 0, offset: 0, limit: 48 }),
    });
  });
  await page.route("**/api/catalog/metadata**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ kind: "series", matched: false, imdbId: null }),
    });
  });
}

async function wireCatalogSeriesDetail(page) {
  await page.route("**/api/catalog/metadata**", async (route) => {
    const url = new URL(route.request().url());
    const imdbId = url.searchParams.get("imdbId") ?? "tt0903747";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogMetadata("series", imdbId)),
    });
  });
  await page.route("**/api/tmdb/credits**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cast: MOCK_TMDB_CAST }),
    });
  });
}

async function waitScrollSettled(page) {
  let last = -1;
  for (let i = 0; i < 12; i++) {
    const y = await page.evaluate(() => window.scrollY);
    if (y === last && i > 2) return;
    last = y;
    await page.waitForTimeout(180);
  }
}

async function assertMobileOpenAtTop(page, selectors) {
  await waitScrollSettled(page);
  const result = await page.evaluate((sel) => {
    const vh = window.innerHeight;
    const visible = (selector) => {
      const el = document.querySelector(selector);
      if (!el) return { ok: false, reason: "missing" };
      const r = el.getBoundingClientRect();
      const inView =
        r.top >= -2 && r.top < vh * 0.92 && r.bottom > vh * 0.04;
      return {
        ok: inView,
        top: r.top,
        bottom: r.bottom,
      };
    };
    return {
      scrollY: window.scrollY,
      title: visible(sel.title),
      description: visible(sel.description),
      picker: visible(sel.picker),
    };
  }, selectors);

  if (result.scrollY > 2) {
    throw new Error(`expected scrollY≈0, got ${result.scrollY}`);
  }
  for (const key of ["title", "description", "picker"]) {
    const row = result[key];
    if (!row?.ok) {
      throw new Error(
        `${key} not in first viewport: ${JSON.stringify(result)}`
      );
    }
  }
  console.log(
    `series-detail-mobile-scroll OK ${selectors.label} (scrollY=${result.scrollY})`
  );
}

const MAIN_PAGE_HEIGHT_PX = {
  desktop1440: 2435,
  tv1920: 3082,
};

async function assertWideLayoutUnchanged(page, path, label) {
  await page.goto(`${BASE}${path}`, {
    waitUntil: "domcontentloaded",
    timeout: 60_000,
  });
  await page.waitForTimeout(2800);
  await page
    .getByRole("heading", { level: 1, name: /Audit Harbor Line/i })
    .waitFor({ timeout: 25_000 });
  const layout = await page.evaluate(() => ({
    poster: Boolean(
      document.querySelector("[data-iptv-series-poster]")?.offsetParent
    ),
    mobileHero: Boolean(
      document.querySelector("[data-iptv-series-mobile-hero]")?.offsetParent
    ),
    pageHeight: Math.max(
      document.documentElement.scrollHeight,
      document.body?.scrollHeight ?? 0
    ),
  }));
  if (!layout.poster || layout.mobileHero) {
    throw new Error(
      `wide layout regression at ${path}: ${JSON.stringify(layout)}`
    );
  }
  const mainHeight = MAIN_PAGE_HEIGHT_PX[label];
  if (
    mainHeight != null &&
    Math.abs(layout.pageHeight - mainHeight) > 96
  ) {
    throw new Error(
      `page height ${layout.pageHeight}px differs from main ${mainHeight}px (${label})`
    );
  }
  console.log(
    `series-detail-mobile-scroll OK ${label} pageHeight=${layout.pageHeight}px (main ref ${mainHeight}px) ${path}`
  );
}

async function runNpm(script) {
  await new Promise((resolve, reject) => {
    const child = spawn("npm", ["run", script], {
      cwd: root,
      stdio: "inherit",
      env: process.env,
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${script} exited ${code}`))
    );
  });
}

async function waitForOrigin(url) {
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(url, { redirect: "manual" });
      if (r.status > 0 && r.status < 600) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  let server;
  if (!process.env.P0_TEST_BASE_URL) {
    if (process.env.SKIP_ROUND2_BUILD !== "1") {
      await runNpm("build");
    }
    server = spawn("npm", ["run", "start"], {
      cwd: root,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PORT: String(PORT) },
    });
    server.stdout?.on("data", (c) => process.stdout.write(c));
    server.stderr?.on("data", (c) => process.stderr.write(c));
    await waitForOrigin(BASE);
  }

  const browser = await chromium.launch({ headless: true });
  try {
    const accountKey = browseAccountKey(MOCK_CREDS);
    const resumePrefs = seedIptvResumePrefs(accountKey);

    const iptvContext = await browser.newContext({
      ...IPHONE,
      viewport: { width: 390, height: 844 },
    });
    const iptvPage = await iptvContext.newPage();
    await applyRound2Mocks(iptvPage, { sourcesMode: false });
    await iptvPage.unroute("**/api/xtream**");
    await wireIptvSeriesDetail(iptvPage);
    await seedRound2Browser(iptvPage);
    await iptvPage.addInitScript((prefs) => {
      try {
        const raw = localStorage.getItem("iptv-prefs");
        const base = raw ? JSON.parse(raw) : { state: {}, version: 0 };
        base.state = {
          ...(base.state ?? {}),
          vodResumeSec: {
            ...(base.state?.vodResumeSec ?? {}),
            ...prefs.vodResumeSec,
          },
          seriesBrowseFocus: {
            ...(base.state?.seriesBrowseFocus ?? {}),
            ...prefs.seriesBrowseFocus,
          },
        };
        localStorage.setItem("iptv-prefs", JSON.stringify(base));
      } catch {
        /* noop */
      }
    }, resumePrefs);
    await iptvPage.goto(`${BASE}/app/series/${IPTV_SERIES_ID}`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await iptvPage
      .getByRole("heading", { level: 1, name: /Audit Harbor Line/i })
      .waitFor({ timeout: 25_000 });
    await assertMobileOpenAtTop(iptvPage, {
      label: "iptv",
      title: "[data-series-detail-title]",
      description: "[data-series-detail-description]",
      picker: "[data-iptv-series-season-picker]",
    });
    await iptvContext.close();

    const catalogContext = await browser.newContext({
      ...IPHONE,
      viewport: { width: 390, height: 844 },
    });
    const catalogPage = await catalogContext.newPage();
    await applyRound2Mocks(catalogPage, { sourcesMode: true });
    await seedRound2Browser(catalogPage);
    await wireCatalogSeriesDetail(catalogPage);
    await catalogPage.goto(`${BASE}/app/series/tt0903747`, {
      waitUntil: "domcontentloaded",
      timeout: 60_000,
    });
    await catalogPage
      .getByRole("heading", { level: 1 })
      .waitFor({ timeout: 25_000 });
    await assertMobileOpenAtTop(catalogPage, {
      label: "catalog",
      title: "[data-series-detail-title]",
      description: "[data-series-detail-description]",
      picker: "[data-catalog-season-picker]",
    });
    await catalogContext.close();

    const desktopContext = await browser.newContext({
      viewport: { width: 1440, height: 900 },
    });
    const desktopPage = await desktopContext.newPage();
    await applyRound2Mocks(desktopPage, { sourcesMode: false });
    await desktopPage.unroute("**/api/xtream**");
    await wireIptvSeriesDetail(desktopPage);
    await seedRound2Browser(desktopPage);
    await assertWideLayoutUnchanged(
      desktopPage,
      `/app/series/${IPTV_SERIES_ID}`,
      "desktop1440"
    );
    await desktopContext.close();

    const tvContext = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: TIZEN_UA,
    });
    const tvPage = await tvContext.newPage();
    await applyRound2Mocks(tvPage, { sourcesMode: false });
    await tvPage.unroute("**/api/xtream**");
    await wireIptvSeriesDetail(tvPage);
    await seedRound2Browser(tvPage, { tv: true });
    await assertWideLayoutUnchanged(
      tvPage,
      `/app/series/${IPTV_SERIES_ID}`,
      "tv1920"
    );
    await tvContext.close();
  } finally {
    await browser.close();
    if (server) server.kill("SIGTERM");
  }
}

main().catch((err) => {
  console.error("series-detail-mobile-scroll failed:", err);
  process.exit(1);
});