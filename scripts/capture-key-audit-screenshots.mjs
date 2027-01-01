#!/usr/bin/env node
import { chromium } from "playwright";
import path from "node:path";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";
import {
  mockCatalogMetadata,
  mockCatalogSourcesShelvesForScreenshot,
} from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const OUT = path.join(process.cwd(), "docs/ui-audit-screenshots/after");

const pages = [
  { name: "home-sources", path: "/app" },
  { name: "movies-sources", path: "/app/movies" },
  { name: "series-detail-sources", path: "/app/series/tt0903747" },
  { name: "search-sources", path: "/app/search?q=batman" },
];

const viewports = [
  { name: "desktop-1440", width: 1440, height: 900, tv: false },
  { name: "mobile-390", width: 390, height: 844, tv: false },
  { name: "tv-1920", width: 1920, height: 1080, tv: true },
];

async function main() {
  const browser = await chromium.launch();
  for (const vp of viewports) {
    for (const p of pages) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        ...(vp.tv
          ? { userAgent: "Mozilla/5.0 (SMART-TV) StreamlyAudit/1.0" }
          : {}),
      });
      const page = await context.newPage();
      await seedRound2Browser(page);
      await applyRound2Mocks(page);
      await page.route("**/api/catalog-sources/shelves**", async (route) => {
        const kind = new URL(route.request().url()).searchParams.get("kind") ?? "movie";
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(mockCatalogSourcesShelvesForScreenshot(kind)),
        });
      });
      await page.route("**/api/catalog/metadata**", async (route) => {
        const url = new URL(route.request().url());
        const kind = url.searchParams.get("kind") === "series" ? "series" : "movie";
        const imdb = url.searchParams.get("imdbId") ?? "tt1";
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(mockCatalogMetadata(kind, imdb)),
        });
      });
      await page.goto(`${BASE}${p.path}`, { waitUntil: "load", timeout: 60_000 });
      await page.waitForTimeout(4500);
      if (p.path === "/app") {
        await page
          .locator('[data-home-section="trending-movies"]')
          .waitFor({ timeout: 20_000 })
          .catch(() => undefined);
        if (vp.tv) {
          await page.evaluate(() =>
            window.scrollTo({
              top: 720,
              behavior: "instant",
            })
          );
          await page.waitForTimeout(700);
          await page
            .locator('[data-home-section="trending-movies"] h2')
            .waitFor({ timeout: 15_000 })
            .catch(() => undefined);
        }
      }
      await page
        .locator(
          "[data-catalog-billboard-backdrop], [data-catalog-detail-backdrop], [data-tv-shelf-row] h2"
        )
        .first()
        .waitFor({ timeout: 20_000 })
        .catch(() => undefined);
      if (p.name === "home-sources" && vp.tv) {
        await page
          .locator("[data-catalog-billboard-backdrop]")
          .first()
          .waitFor({ state: "visible", timeout: 25_000 })
          .catch(() => undefined);
        const fixtureTitles = await page
          .locator('[data-home-section="trending-movies"], [data-catalog-billboard-hero]')
          .getByText(/\bAudit (Film|Series) [34]\b/i)
          .count();
        if (fixtureTitles > 0) {
          console.error(
            "capture-key-audit-screenshots: fixture billboard titles on TV home",
            { fixtureTitles }
          );
          process.exit(1);
        }
      }
      await page.screenshot({
        path: path.join(OUT, `${p.name}-${vp.name}.png`),
      });
      if (p.name === "home-sources") {
        await page.evaluate(() => window.scrollTo(0, 700));
        await page.waitForTimeout(700);
        await page.screenshot({
          path: path.join(OUT, `${p.name}-scrolled-${vp.name}.png`),
        });
      }
      await context.close();
    }
  }
  await browser.close();
  console.log("key audit screenshots OK");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});