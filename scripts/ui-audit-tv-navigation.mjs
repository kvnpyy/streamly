#!/usr/bin/env node
/**
 * TV D-pad navigation smoke: arrow keys across sources browse (hero → rows).
 */
import { chromium } from "playwright";
import {
  MOCK_AUTH_SESSION,
  AUDIT_BACKDROP,
} from "./ui-audit-fixtures.mjs";

const poster = (n) => `/audit-fixtures/poster-${String(n).padStart(2, "0")}.png`;

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const sourcesMode = process.env.UI_AUDIT_SOURCES_MODE !== "0";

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
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(sourcesMode ? MOCK_AUTH_SESSION : "null"),
    });
  });
  await page.route("**/api/admin/me**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, admin: false }),
    });
  });

  if (sourcesMode) {
    await page.route("**/api/stream-sources/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          sourcesMode: true,
          ready: true,
          canUse: true,
          grantedSources: [{ id: "audit", name: "Audit" }],
          iptvFallbackEnabled: false,
        }),
      });
    });
    await page.route("**/api/catalog-sources/shelves**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          trending: [
            { imdbId: "tt0137523", title: "Hero Film", year: "2024", poster: poster(1) },
            { imdbId: "tt0111161", title: "Row Film A", year: "2020", poster: poster(2) },
            { imdbId: "tt0468569", title: "Row Film B", year: "2008", poster: poster(3) },
          ],
          top: [
            { imdbId: "tt1375666", title: "Row Film C", year: "2010", poster: poster(4) },
          ],
          genreShelves: [
            {
              genre: "Action",
              items: [{ imdbId: "tt0816692", title: "Row Film D", year: "2014", poster: poster(5) }],
            },
          ],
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
          background: AUDIT_BACKDROP,
          synopsis: "Hero copy",
          genres: ["Action"],
          source: "tmdb",
        }),
      });
    });
  } else {
    const { mockVodDiscoveryShelves, MOCK_VOD_SLIM, MOCK_VOD_ITEMS } = await import(
      "./ui-audit-fixtures.mjs"
    );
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
    await page.route("**/api/stream-sources/**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ sourcesMode: false, ready: true }),
      });
    });
  }

  await page.goto(`${BASE}/app/movies`, { waitUntil: "domcontentloaded" });
  await page.waitForTimeout(3200);

  const heroFocused = await page.waitForFunction(
    () => {
      const el = document.activeElement;
      const label = el?.textContent ?? "";
      return /Play/i.test(label);
    },
    { timeout: 8000 }
  ).then(() => true).catch(() => false);

  const shelfRowIndex = () =>
    page.evaluate(() => {
      const el = document.activeElement;
      const row = el?.closest("[data-tv-shelf-row]");
      if (!row) return -1;
      const main = document.querySelector("[data-tv-focus-root] main")?.parentElement
        ?? document.querySelector("[data-tv-focus-root]")
        ?? document.body;
      const scope =
        el?.closest(".space-y-8") ??
        el?.closest("[data-tv-focus-root]") ??
        main;
      return [...scope.querySelectorAll("[data-tv-shelf-row]")].indexOf(row);
    });

  const trail = [heroFocused ? "hero-play" : "hero-miss"];
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(250);
  const rowIdx1 = await shelfRowIndex();
  const row1 = await page.evaluate(() => {
    const el = document.activeElement;
    return Boolean(el?.closest("[data-tv-shelf-row]") && el?.closest("[data-tv-card-root]"));
  });
  trail.push(row1 ? `row1-idx${rowIdx1}` : "no-row1");
  await page.keyboard.press("ArrowDown");
  await page.waitForTimeout(250);
  const rowIdx2 = await shelfRowIndex();
  const row2 = await page.evaluate(() => {
    const el = document.activeElement;
    return Boolean(el?.closest("[data-tv-shelf-row]") && el?.closest("[data-tv-card-root]"));
  });
  trail.push(row2 ? `row2-idx${rowIdx2}` : "no-row2");
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(200);
  const movedAlong = await page.evaluate(() => {
    const el = document.activeElement;
    return Boolean(el?.closest("[data-tv-card-root]"));
  });
  trail.push(movedAlong ? "along-row" : "no-along");

  const ok = heroFocused && row1 && row2 && rowIdx2 >= 2 && movedAlong;
  if (!ok) {
    console.error("TV navigation failed:", trail);
    process.exit(1);
  }
  console.log(
    sourcesMode
      ? "TV arrow-key navigation OK (Sources mode)"
      : "TV arrow-key navigation OK"
  );
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});