#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await seedRound2Browser(page);
  await applyRound2Mocks(page);
  await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  const sections = [
    "continue-watching",
    "trending-movies",
    "trending-shows",
    "top-10",
    "live-tv",
  ];
  const missing = [];
  for (const id of sections) {
    const ok = (await page.locator(`[data-home-section="${id}"]`).count()) > 0;
    if (!ok) missing.push(id);
  }
  if (missing.length) {
    console.error("Home missing sections:", missing.join(", "));
    process.exit(1);
  }
  console.log("round2-home-sections OK");
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});