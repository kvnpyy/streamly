#!/usr/bin/env node
import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import {
  MOCK_AUTH_SESSION,
  MOCK_LIVE_CATEGORIES,
  MOCK_LIVE_STREAMS,
  LIVE_COUNT_BY_CAT,
  mockShortEpgListings,
} from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const OUT = process.env.EPG_SCREENSHOT_DIR ?? "/opt/cursor/artifacts/epg-filter-ui";

const VIEWPORTS = [
  { id: "desktop", width: 1280, height: 800, isMobile: false, tv: false },
  { id: "mobile", width: 390, height: 844, isMobile: true, tv: false },
  { id: "tv", width: 1920, height: 1080, isMobile: false, tv: true },
];

async function seed(page, vp) {
  await page.addInitScript(
    ({ session, cats, streams, counts }) => {
      localStorage.setItem("stream-auth-v1", JSON.stringify(session));
      localStorage.setItem(
        "stream-prefs-v8",
        JSON.stringify({
          state: {
            tvRegionFilter: "North America",
            browseByAccount: {
              "http://mock-panel.local|demo": {
                liveCategory: "all",
                liveView: "list",
                liveShowAllChannels: false,
              },
            },
          },
          version: 8,
        })
      );
      window.__STREAMLY_UI_AUDIT__ = { cats, streams, counts };
    },
    {
      session: MOCK_AUTH_SESSION,
      cats: MOCK_LIVE_CATEGORIES,
      streams: MOCK_LIVE_STREAMS,
      counts: LIVE_COUNT_BY_CAT,
    }
  );

  await page.route("**/api/xtream**", async (route) => {
    const url = new URL(route.request().url());
  const action = url.searchParams.get("action");
    if (action === "get_short_epg") {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ epg_listings: mockShortEpgListings() }),
      });
    }
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({}),
    });
  });

  await page.route("**/api/live/catalog/channels**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ streams: MOCK_LIVE_STREAMS.slice(0, 24) }),
    });
  });

  await page.route("**/api/live/catalog**", async (route) => {
    return route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: MOCK_LIVE_CATEGORIES,
        countByCategoryId: LIVE_COUNT_BY_CAT,
      }),
    });
  });
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      isMobile: vp.isMobile,
      userAgent: vp.tv
        ? "Mozilla/5.0 (SmartTV; Streamly) AppleWebKit/537.36 Chrome/120.0.0.0 Safari/537.36"
        : undefined,
    });
    const page = await context.newPage();
    await seed(page, vp);
    await page.goto(`${BASE}/app/live`, { waitUntil: "networkidle" });
    await page.waitForTimeout(vp.tv ? 2500 : 1500);
    const file = path.join(OUT, `live-guide-filter-${vp.id}.png`);
    await page.screenshot({ path: file, fullPage: false });
    console.log("wrote", file);
    await context.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});