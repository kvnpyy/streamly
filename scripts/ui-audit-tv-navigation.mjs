#!/usr/bin/env node
/**
 * TV D-pad navigation: Sources browse + catalog detail pages (real keyboard events).
 */
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";
import { mockCatalogMetadata, MOCK_TMDB_CAST } from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const sourcesMode = process.env.UI_AUDIT_SOURCES_MODE !== "0";

function shelfRowIndex(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    const row = el?.closest("[data-tv-shelf-row]");
    if (!row) return -1;
    const scope =
      el?.closest("[data-tv-focus-root]") ??
      el?.closest(".pb-10") ??
      el?.closest(".space-y-8") ??
      document.body;
    return [...scope.querySelectorAll("[data-tv-shelf-row]")].indexOf(row);
  });
}

function focusRegion(page) {
  return page.evaluate(() => {
    const el = document.activeElement;
    if (el?.closest("[data-catalog-detail-actions]")) return "actions";
    if (el?.closest("[data-catalog-season-row]")) return "season";
    if (el?.closest("[data-catalog-episode-row]")) return "episode";
    if (el?.closest("[data-catalog-cast-row]")) return "cast";
    if (el?.closest("[data-catalog-more-like-this]")) return "similar";
    if (el?.closest("[data-tv-shelf-row]")) return "shelf";
    if (el?.closest("[data-catalog-billboard-hero]")) return "hero";
    return "other";
  });
}

async function wireDetailMocks(page) {
  await page.route("**/api/catalog/metadata**", async (route) => {
    const url = new URL(route.request().url());
    const kind = url.searchParams.get("kind") === "series" ? "series" : "movie";
    const imdbId = url.searchParams.get("imdbId") ?? "tt1234567";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogMetadata(kind, imdbId)),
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

async function testBrowseMovies(page) {
  await page.goto(`${BASE}/app/movies`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3200);

  const heroFocused = await page
    .waitForFunction(
      () => {
        const el = document.activeElement;
        const label = el?.textContent ?? "";
        return /Play/i.test(label);
      },
      { timeout: 8000 }
    )
    .then(() => true)
    .catch(() => false);

  const trail = [heroFocused ? "hero-play" : "hero-miss"];
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(250);
  const rowIdx1 = await shelfRowIndex(page);
  const row1 = await page.evaluate(() => {
    const el = document.activeElement;
    return Boolean(
      el?.closest("[data-tv-shelf-row]") && el?.closest("[data-tv-card-root]")
    );
  });
  trail.push(row1 ? `row1-idx${rowIdx1}` : "no-row1");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(250);
  const rowIdx2 = await shelfRowIndex(page);
  const row2 = await page.evaluate(() => {
    const el = document.activeElement;
    return Boolean(
      el?.closest("[data-tv-shelf-row]") && el?.closest("[data-tv-card-root]")
    );
  });
  trail.push(row2 ? `row2-idx${rowIdx2}` : "no-row2");

  const ok = heroFocused && row1 && row2 && rowIdx2 >= 2;
  if (!ok) {
    console.error("TV browse navigation failed:", trail);
    return false;
  }
  console.log("TV browse movies OK", trail.join(" "));
  return true;
}

async function testSeriesDetail(page) {
  await page.goto(`${BASE}/app/series/tt0903747`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(4000);
  await page
    .getByRole("button", { name: /Play S1 E1/i })
    .first()
    .focus()
    .catch(() => undefined);

  const regions = [await focusRegion(page)];
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(220);
    regions.push(await focusRegion(page));
  }
  const hitSeason = regions.includes("season");
  const hitEpisode = regions.includes("episode");
  const similarBeforeEpisodes =
    regions.indexOf("similar") >= 0 &&
    regions.indexOf("similar") < regions.indexOf("episode");
  const ok = hitSeason && hitEpisode && !similarBeforeEpisodes;
  if (!ok) {
    console.error("TV series detail navigation failed:", regions);
    return false;
  }
  console.log("TV series detail OK", regions.join(" -> "));
  return true;
}

async function testMovieDetail(page) {
  await page.goto(`${BASE}/app/movies/tt0137523`, {
    waitUntil: "domcontentloaded",
  });
  await page.waitForTimeout(4000);
  await page.getByRole("button", { name: /^Play$/i }).first().focus();

  const regions = [await focusRegion(page)];
  for (let i = 0; i < 4; i++) {
    await page.keyboard.press("ArrowDown");
    await page.waitForTimeout(220);
    regions.push(await focusRegion(page));
  }
  const hitCast = regions.includes("cast");
  const hitSimilar = regions.includes("similar");
  const similarBeforeCast =
    regions.indexOf("similar") >= 0 &&
    regions.indexOf("cast") >= 0 &&
    regions.indexOf("similar") < regions.indexOf("cast");
  const ok = hitCast && hitSimilar && !similarBeforeCast;
  if (!ok) {
    console.error("TV movie detail navigation failed:", regions);
    return false;
  }
  console.log("TV movie detail OK", regions.join(" -> "));
  return true;
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent:
      "Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 StreamlyAudit/1.0",
  });
  const page = await context.newPage();
  await seedRound2Browser(page);
  if (sourcesMode) {
    await applyRound2Mocks(page);
    await wireDetailMocks(page);
  }

  let ok = await testBrowseMovies(page);
  if (sourcesMode) {
    ok = (await testSeriesDetail(page)) && ok;
    ok = (await testMovieDetail(page)) && ok;
  }

  await browser.close();
  if (!ok) process.exit(1);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});