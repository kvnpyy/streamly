#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await seedRound2Browser(page);
  await applyRound2Mocks(page);
  await page.goto(`${BASE}/app/search?q=batman`, { waitUntil: "domcontentloaded" });
  await page
    .getByRole("heading", { name: /^Movies \(\d+\)/i })
    .waitFor({ state: "visible", timeout: 20_000 })
    .catch(() => undefined);
  await page.waitForTimeout(1500);
  const emptyVisible = await page
    .getByText(/No results for/i)
    .isVisible()
    .catch(() => false);
  const moviesHeading = await page.getByRole("heading", { name: /^Movies \(\d+\)/i }).count();
  const cards = await page.locator("a[href*='/app/movies/'], a[href*='/app/series/']").count();
  if (emptyVisible || moviesHeading < 1 || cards < 1) {
    console.error(
      "Search UI expected catalog hits (no empty state, Movies section, cards);",
      { emptyVisible, moviesHeading, cards }
    );
    process.exit(1);
  }
  console.log("round2-search-results OK (", cards, "cards)");
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});