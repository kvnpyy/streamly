#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function firstTitleInSection(page, heading) {
  const section = page.locator("section", {
    has: page.getByRole("heading", { name: heading, exact: true }),
  });
  const title = await section.locator(".text-sm.font-medium").first().textContent();
  return title?.trim() ?? "";
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await seedRound2Browser(page);
  await applyRound2Mocks(page);
  await page.goto(`${BASE}/app/movies`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4000);
  const action = await firstTitleInSection(page, "Action");
  const comedy = await firstTitleInSection(page, "Comedy");
  if (!action || !comedy) {
    console.error("Genre rows missing titles:", { action, comedy });
    process.exit(1);
  }
  if (action === comedy) {
    console.error("Genre rows not distinct (same first title):", { action, comedy });
    process.exit(1);
  }
  console.log("round2-genre-distinct OK", { action, comedy });
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});