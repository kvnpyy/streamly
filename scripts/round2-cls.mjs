#!/usr/bin/env node
import { chromium } from "playwright";
import { MOCK_AUTH_SESSION } from "./ui-audit-fixtures.mjs";
import {
  MOCK_CLS_FAVORITES,
  MOCK_CLS_RECENTS,
  MOCK_CLS_VOD_RESUME,
} from "./round2-mock-cls-prefs.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const MAX_CLS = Number(process.env.ROUND2_MAX_CLS ?? "0.1");
const EMPTY_SERVER = process.env.ROUND2_CLS_EMPTY_SERVER === "1";
const SHELF_DELAY_MS = Number(
  process.env.ROUND2_CLS_SHELF_DELAY_MS ?? (EMPTY_SERVER ? "0" : "900")
);
const META_DELAY_MS = Number(process.env.ROUND2_CLS_META_DELAY_MS ?? "750");
const IMAGE_DELAY_MS = Number(process.env.ROUND2_CLS_IMAGE_DELAY_MS ?? "400");
const CLOUD_PREFS_DELAY_MS = Number(
  process.env.ROUND2_CLS_CLOUD_DELAY_MS ?? (EMPTY_SERVER ? "0" : "2500")
);
const SESSION_DELAY_MS = Number(
  process.env.ROUND2_CLS_SESSION_DELAY_MS ?? (EMPTY_SERVER ? "0" : "2200")
);

async function measureCls(page, path, extraWaitMs = 0) {
  await page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 60_000 });
  const result = await page.evaluate(async (waitMs) => {
    let cls = 0;
    const attributions = [];
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        cls += entry.value;
        for (const src of entry.sources ?? []) {
          const node = src.node;
          const hint =
            node instanceof Element
              ? node.tagName +
                (node.getAttribute("data-home-section")
                  ? `[${node.getAttribute("data-home-section")}]`
                  : "") +
                (node.getAttribute("data-catalog-billboard-hero")
                  ? "[billboard]"
                  : "") +
                (node.className && typeof node.className === "string"
                  ? `.${node.className.split(" ").slice(0, 2).join(".")}`
                  : "")
              : "unknown";
          attributions.push({ value: entry.value, hint });
        }
      }
    });
    observer.observe({ type: "layout-shift", buffered: true });
    await new Promise((r) => setTimeout(r, 6500 + waitMs));
    observer.disconnect();
    return { cls, attributions: attributions.slice(0, 16) };
  }, extraWaitMs);
  return result;
}

async function seedEmptyLocalStorage(page) {
  await page.addInitScript(() => {
    localStorage.removeItem("iptv-prefs");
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

async function installRealisticMocks(page, { homeSeriesOnly = false } = {}) {
  const { MOCK_CREDS, MOCK_AUTH_SESSION: auth } = await import(
    "./ui-audit-fixtures.mjs"
  );
  await page.route("**/api/iptv/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ creds: MOCK_CREDS }),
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
  await page.route("**/api/auth/session**", async (route) => {
    await new Promise((r) => setTimeout(r, SESSION_DELAY_MS));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(auth),
    });
  });
  await page.route("**/api/admin/me**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true, admin: false }),
    });
  });
  await page.route("**/api/catalog/metadata**", async (route) => {
    await new Promise((r) => setTimeout(r, META_DELAY_MS));
    const url = route.request().url();
    const kind = url.includes("kind=series") ? "series" : "movie";
    const { mockCatalogMetadata } = await import("./ui-audit-fixtures.mjs");
    const imdbId = new URL(url).searchParams.get("imdbId") ?? "tt0137523";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogMetadata(kind, imdbId)),
    });
  });
  await page.route("**/api/catalog-sources/shelves**", async (route) => {
    const url = route.request().url();
    const kind = url.includes("kind=series") ? "series" : "movie";
    const delay =
      homeSeriesOnly && kind === "movie" ? Math.min(200, SHELF_DELAY_MS) : SHELF_DELAY_MS;
    await new Promise((r) => setTimeout(r, delay));
    const { mockCatalogSourcesShelves } = await import("./ui-audit-fixtures.mjs");
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogSourcesShelves(kind)),
    });
  });
  const favPayload = EMPTY_SERVER ? [] : MOCK_CLS_FAVORITES;
  const recPayload = EMPTY_SERVER ? [] : MOCK_CLS_RECENTS;
  await page.route("**/api/favorites**", async (route) => {
    await new Promise((r) => setTimeout(r, CLOUD_PREFS_DELAY_MS));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ favorites: favPayload }),
    });
  });
  await page.route("**/api/watch-state**", async (route) => {
    await new Promise((r) => setTimeout(r, CLOUD_PREFS_DELAY_MS));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        recents: recPayload,
        ...(EMPTY_SERVER
          ? { vodResumeSec: {}, seriesProgress: {} }
          : MOCK_CLS_VOD_RESUME),
      }),
    });
  });
  await page.route(
    (url) => url.pathname.includes("/api/img") || /\.(jpe?g|png|webp)(\?|$)/i.test(url.pathname),
    async (route) => {
      await new Promise((r) => setTimeout(r, IMAGE_DELAY_MS));
      await route.continue();
    }
  );
}

async function seedIptvAuth(page) {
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

async function main() {
  const browser = await chromium.launch();
  const scenarios = [
    {
      path: "/app",
      homeSeriesOnly: !EMPTY_SERVER,
      labelSuffix: EMPTY_SERVER ? "-empty-server" : "-seeded",
    },
    {
      path: "/app/movies",
      homeSeriesOnly: false,
      labelSuffix: EMPTY_SERVER ? "-movies-empty" : "-movies",
    },
  ];
  for (const vp of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    for (const { path, homeSeriesOnly, labelSuffix } of scenarios) {
      if (EMPTY_SERVER && path === "/app/movies") continue;
      if (EMPTY_SERVER && vp.name === "desktop") continue;
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
      });
      await seedIptvAuth(page);
      await seedEmptyLocalStorage(page);
      await installRealisticMocks(page, { homeSeriesOnly });
      const label = `${vp.name}${path === "/app/movies" ? "-movies" : ""}${labelSuffix}`;
      const extra = vp.name === "mobile" ? 1200 : 800;
      const { cls, attributions } = await measureCls(page, path, extra);
      await page.close();
      if (cls > MAX_CLS) {
        console.error(
          `CLS ${cls.toFixed(3)} on ${label} exceeds ${MAX_CLS}`,
          attributions
        );
        process.exit(1);
      }
      console.log(`round2-cls OK ${label}=${cls.toFixed(3)}`);
    }
  }
  if (!EMPTY_SERVER) {
    console.log("round2-cls OK empty-server skipped (separate run)");
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});