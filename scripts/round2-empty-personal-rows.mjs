#!/usr/bin/env node
import { chromium } from "playwright";
import {
  MOCK_CLS_FAVORITES,
  MOCK_CLS_RECENTS,
} from "./round2-mock-cls-prefs.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const SESSION_DELAY_MS = Number(process.env.ROUND2_CLS_SESSION_DELAY_MS ?? "2200");
const CLOUD_PREFS_DELAY_MS = Number(process.env.ROUND2_CLS_CLOUD_DELAY_MS ?? "2500");

async function seedEmptyLocalStorage(page) {
  await page.addInitScript(() => {
    localStorage.setItem(
      "iptv-prefs",
      JSON.stringify({
        state: {
          favorites: [],
          recents: [],
          vodResumeSec: {},
          hideAdult: false,
          parentalUnlocked: false,
        },
        version: 8,
      })
    );
  });
}

async function seedIptvAuth(page) {
  const { MOCK_CREDS } = await import("./ui-audit-fixtures.mjs");
  await page.addInitScript(() => {
    localStorage.setItem(
      "iptv-auth",
      JSON.stringify({
        state: {
          creds: MOCK_CREDS,
          account: {
            user_info: { status: "Active" },
            server_info: { time_now: "2026-06-13" },
          },
        },
        version: 1,
      })
    );
  });
}

async function installMocks(page) {
  const { MOCK_CREDS, MOCK_AUTH_SESSION } = await import(
    "./ui-audit-fixtures.mjs"
  );
  await page.route("**/api/iptv/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ creds: MOCK_CREDS }),
    });
  });
  await page.route("**/api/auth/session**", async (route) => {
    await new Promise((r) => setTimeout(r, SESSION_DELAY_MS));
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
        iptvFallbackEnabled: true,
        ready: true,
      }),
    });
  });
  await page.route("**/api/catalog-sources/shelves**", async (route) => {
    const kind = new URL(route.request().url()).searchParams.get("kind") ?? "movie";
    const { mockCatalogSourcesShelves } = await import("./ui-audit-fixtures.mjs");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogSourcesShelves(kind)),
    });
  });
  await page.route("**/api/favorites**", async (route) => {
    await new Promise((r) => setTimeout(r, CLOUD_PREFS_DELAY_MS));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ favorites: [] }),
    });
  });
  await page.route("**/api/watch-state**", async (route) => {
    await new Promise((r) => setTimeout(r, CLOUD_PREFS_DELAY_MS));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        recents: [],
        vodResumeSec: {},
        seriesProgress: {},
      }),
    });
  });
}

async function main() {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await seedIptvAuth(page);
  await seedEmptyLocalStorage(page);
  await installMocks(page);
  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(10_500);
  const continueRow = await page.locator('[data-home-section="continue-watching"]').count();
  const myListRow = await page.locator('[data-home-section="my-list"]').count();
  const continuePlaceholder = await page
    .locator('[data-home-section="continue-watching"] .skeleton')
    .count();
  const myListPlaceholder = await page
    .locator('[data-home-section="my-list"] .skeleton')
    .count();
  await browser.close();
  if (continueRow > 0 || myListRow > 0) {
    console.error("round2-empty-personal-rows expected no personal rows", {
      continueRow,
      myListRow,
      continuePlaceholder,
      myListPlaceholder,
    });
    process.exit(1);
  }
  console.log("round2-empty-personal-rows OK (no continue or My List rows)");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});