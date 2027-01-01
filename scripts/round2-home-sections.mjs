#!/usr/bin/env node
import { chromium } from "playwright";
import {
  MOCK_AUTH_SESSION,
  MOCK_TMDB_CAST,
  mockCatalogMetadata,
} from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.route("**/api/auth/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_AUTH_SESSION),
    });
  });
  await page.route("**/api/stream-sources/access**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        canUse: true,
        sourcesMode: true,
        grantedSources: [{ id: "audit", name: "Audit" }],
        iptvFallbackEnabled: false,
        ready: true,
      }),
    });
  });
  await page.route("**/api/catalog-sources/shelves**", async (route) => {
    const kind = new URL(route.request().url()).searchParams.get("kind");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        trending: [
          { imdbId: "tt0137523", title: "Audit Film", year: "2024", poster: "/audit-fixtures/poster-01.png" },
        ],
        top: [],
        genreShelves: [{ genre: "Action", items: [{ imdbId: "tt0111161", title: "Audit B", year: "2020" }] }],
      }),
    });
  });
  await page.route("**/api/live/**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ streams: [], categories: [] }) });
  });
  await page.route("**/api/tmdb/credits**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ cast: MOCK_TMDB_CAST }) });
  });
  await page.route("**/api/catalog/metadata**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogMetadata("movie", "tt0137523")),
    });
  });
  await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const sections = [
    "continue-watching",
    "trending-movies",
    "trending-shows",
    "top-10",
    "live-tv",
  ];
  const missing = [];
  for (const id of sections) {
    if (id === "continue-watching") continue;
    const ok = (await page.locator(`[data-home-section="${id}"]`).count()) > 0;
    if (!ok) missing.push(id);
  }
  if (missing.length) {
    console.error("Home missing sections:", missing.join(", "));
    process.exit(1);
  }
  console.log("Home sections OK");
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});