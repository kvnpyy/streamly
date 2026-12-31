#!/usr/bin/env node
/**
 * TV D-pad navigation smoke: arrow keys only across movies browse (living-room).
 */
import { chromium } from "playwright";
import {
  mockVodDiscoveryShelves,
  MOCK_VOD_SLIM,
  MOCK_VOD_ITEMS,
} from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent:
      "Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 StreamlyAudit/1.0",
  });
  const page = await context.newPage();

  await page.addInitScript(() => {
    localStorage.setItem(
      "iptv-auth",
      JSON.stringify({
        state: {
          creds: {
            server: "http://mock-panel.local",
            username: "demo",
            password: "demo",
          },
          account: { user_info: { status: "Active" }, server_info: {} },
        },
        version: 1,
      })
    );
    localStorage.setItem("iptv-tv-browser", "1");
    localStorage.setItem("iptv-living-room", "1");
    localStorage.setItem("iptv-comfort-tv", "1");
  });

  await page.route("**/api/iptv/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        creds: { server: "http://mock-panel.local", username: "demo", password: "demo" },
      }),
    });
  });
  await page.route("**/api/auth/session**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  await page.route("**/api/vod/discovery-shelves**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockVodDiscoveryShelves("movie")),
    });
  });
  await page.route("**/api/vod/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...MOCK_VOD_SLIM,
        items: MOCK_VOD_ITEMS,
        streams: MOCK_VOD_ITEMS,
        total: MOCK_VOD_ITEMS.length,
      }),
    });
  });
  await page.route("**/api/catalog/metadata**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        kind: "movie",
        matched: true,
        background: "/audit-fixtures/backdrop-hero.svg",
        synopsis: "Hero copy",
        genres: ["Action"],
        source: "tmdb",
      }),
    });
  });
  await page.route("**/api/stream-sources/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sourcesMode: false, ready: true }),
    });
  });

  await page.goto(`${BASE}/app/movies`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(2800);

  const focused = [];
  for (let i = 0; i < 6; i++) {
    const onCard = await page.evaluate(
      () => document.activeElement?.closest("[data-tv-card-root]") != null
    );
    focused.push(onCard);
    await page.keyboard.press("ArrowRight");
    await page.waitForTimeout(150);
  }
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(150);
  focused.push(
    await page.evaluate(
      () => document.activeElement?.closest("[data-tv-card-root]") != null
    )
  );

  const moved = focused.filter(Boolean).length >= 3;
  if (!moved) {
    console.error("TV navigation did not move focus across hero/rows:", focused);
    process.exit(1);
  }
  console.log("TV arrow-key navigation OK");
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});