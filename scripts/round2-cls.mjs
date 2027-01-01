#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";
import {
  MOCK_CLS_FAVORITES,
  MOCK_CLS_RECENTS,
  MOCK_CLS_VOD_RESUME,
} from "./round2-mock-cls-prefs.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const MAX_CLS = Number(process.env.ROUND2_MAX_CLS ?? "0.1");
const SHELF_DELAY_MS = Number(process.env.ROUND2_CLS_SHELF_DELAY_MS ?? "900");
const META_DELAY_MS = Number(process.env.ROUND2_CLS_META_DELAY_MS ?? "750");
const IMAGE_DELAY_MS = Number(process.env.ROUND2_CLS_IMAGE_DELAY_MS ?? "400");
const CLOUD_PREFS_DELAY_MS = Number(process.env.ROUND2_CLS_CLOUD_DELAY_MS ?? "2500");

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

async function seedEmptyPrefs(page) {
  await page.addInitScript(() => {
    try {
      const raw = localStorage.getItem("iptv-prefs");
      if (!raw) return;
      const parsed = JSON.parse(raw);
      if (parsed?.state) {
        parsed.state.recents = [];
        parsed.state.favorites = [];
        parsed.state.vodResumeSec = {};
        localStorage.setItem("iptv-prefs", JSON.stringify(parsed));
      }
    } catch {
      /* ignore */
    }
  });
}

async function installDelayedMocks(page, { homeSeriesOnly = false } = {}) {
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
  await page.route("**/api/favorites**", async (route) => {
    await new Promise((r) => setTimeout(r, CLOUD_PREFS_DELAY_MS));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ favorites: MOCK_CLS_FAVORITES }),
    });
  });
  await page.route("**/api/watch-state**", async (route) => {
    await new Promise((r) => setTimeout(r, CLOUD_PREFS_DELAY_MS));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        recents: MOCK_CLS_RECENTS,
        ...MOCK_CLS_VOD_RESUME,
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

async function main() {
  const browser = await chromium.launch();
  const paths = [
    { path: "/app", homeSeriesOnly: true },
    { path: "/app/movies", homeSeriesOnly: false },
  ];
  for (const vp of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    for (const { path, homeSeriesOnly } of paths) {
      const page = await browser.newPage({
        viewport: { width: vp.width, height: vp.height },
      });
      await seedRound2Browser(page);
      await seedEmptyPrefs(page);
      await applyRound2Mocks(page);
      await installDelayedMocks(page, { homeSeriesOnly });
      const label = `${vp.name}${path === "/app/movies" ? "-movies" : ""}`;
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
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});