#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const adminResponses = [];
  page.on("response", (res) => {
    if (res.url().includes("/api/admin/me")) {
      adminResponses.push(res.status());
    }
  });
  await seedRound2Browser(page);
  await applyRound2Mocks(page, { mockAdminMe: false });
  await page.goto(`${BASE}/app/movies/tt0137523`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(4500);
  if (!adminResponses.length) {
    console.error("Expected /api/admin/me request on detail page, saw none");
    process.exit(1);
  }
  if (adminResponses.some((s) => s === 404)) {
    console.error("Unexpected /api/admin/me 404");
    process.exit(1);
  }
  console.log("round2-admin-console OK (admin/me", adminResponses.join(","), ")");
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});