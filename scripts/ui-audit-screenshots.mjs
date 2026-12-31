#!/usr/bin/env node
/**
 * UI audit screenshots for Movies, Series, Live TV (desktop / mobile / TV).
 * Usage:
 *   node scripts/ui-audit-screenshots.mjs --phase before|after
 * Requires dev server at P0_TEST_BASE_URL (default http://127.0.0.1:3000).
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const phase = process.argv.includes("--phase")
  ? process.argv[process.argv.indexOf("--phase") + 1]
  : "after";
const OUT = path.join(
  process.cwd(),
  "docs",
  "ui-audit-screenshots",
  phase
);

const MOCK_CREDS = {
  server: "http://mock-panel.local",
  username: "demo",
  password: "demo",
};

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tv-1920", width: 1920, height: 1080, tv: true },
];

const MOCK_VOD_SLIM = {
  categories: [{ category_id: "10", category_name: "Action", parent_id: 0 }],
  countByCategoryId: { "10": 2 },
};

const MOCK_VOD_ITEMS = [
  {
    stream_id: 501,
    name: "Mock Action One",
    category_id: "10",
    stream_icon: "https://placehold.co/342x513/1a1a2e/eee?text=Film",
    rating: "8.0",
    year: "2024",
  },
  {
    stream_id: 502,
    name: "Mock Action Two",
    category_id: "10",
    stream_icon: "https://placehold.co/342x513/16213e/eee?text=Film+2",
    rating: "7.5",
    year: "2023",
  },
];

const MOCK_LIVE_SLIM = {
  categories: [{ category_id: "1", category_name: "Entertainment", parent_id: 0 }],
  countByCategoryId: { "1": 3 },
};

const MOCK_LIVE = [
  {
    stream_id: 101,
    name: "Demo News HD",
    category_id: "1",
    stream_icon: "https://placehold.co/256x256/0f3460/fff?text=NEWS",
    num: 1,
  },
  {
    stream_id: 102,
    name: "Demo Sports",
    category_id: "1",
    stream_icon: "https://placehold.co/256x256/533483/fff?text=SPORT",
    num: 2,
  },
];

function authPayload() {
  return JSON.stringify({
    state: {
      creds: MOCK_CREDS,
      account: {
        user_info: { status: "Active", max_connections: "1", is_trial: "0" },
        server_info: { time_now: "2026-06-13" },
      },
    },
    version: 1,
  });
}

async function seedAuth(page) {
  await page.addInitScript((payload) => {
    try {
      localStorage.setItem("iptv-auth", payload);
      sessionStorage.setItem(
        "iptv-auth-bridge-v1",
        JSON.stringify({
          creds: { server: "http://mock-panel.local", username: "demo", password: "demo" },
          account: {
            user_info: { status: "Active", max_connections: "1", is_trial: "0" },
            server_info: { time_now: "2026-06-13" },
          },
          at: Date.now(),
        })
      );
    } catch {
      /* noop */
    }
  }, authPayload());
}

async function wireMocks(page) {
  await page.route("**/api/iptv/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ creds: MOCK_CREDS }),
    });
  });
  await page.route("**/api/auth/session**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "null" });
  });
  await page.route("**/api/vod/**", async (route) => {
    const url = route.request().url();
    if (url.includes("discovery-shelves")) {
      const dto = MOCK_VOD_ITEMS.map((m) => ({
        id: m.stream_id,
        href: `/app/movies/${m.stream_id}`,
        poster: m.stream_icon,
        title: m.name,
        subtitle: m.year,
        rating: m.rating,
      }));
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          topRated: dto,
          newlyAdded: dto,
          forYou: dto,
          trending: dto,
          genreShelves: [],
          trendingSynced: true,
        }),
      });
      return;
    }
    if (url.includes("items")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ items: MOCK_VOD_ITEMS, total: 2, offset: 0, limit: 120 }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_VOD_SLIM),
    });
  });
  await page.route("**/api/series/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        topRated: [],
        newlyAdded: [],
        categories: MOCK_VOD_SLIM.categories,
        countByCategoryId: MOCK_VOD_SLIM.countByCategoryId,
      }),
    });
  });
  await page.route("**/api/live/**", async (route) => {
    const url = route.request().url();
    if (url.includes("channels") || url.includes("catalog")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ...MOCK_LIVE_SLIM,
          streams: MOCK_LIVE,
          items: MOCK_LIVE,
          total: MOCK_LIVE.length,
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ epg_listings: [] }),
    });
  });
  await page.route("**/api/stream-sources/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sourcesMode: false, canUseSources: false }),
    });
  });
  await page.route("**/api/catalog/metadata**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        kind: "movie",
        matched: true,
        imdbId: null,
        tmdbId: "1",
        name: "Mock Action One",
        year: "2024",
        poster: MOCK_VOD_ITEMS[0].stream_icon,
        background: "https://placehold.co/1280x720/1a1a2e/fff?text=Backdrop",
        synopsis: "A polished catalog hero synopsis for audit screenshots.",
        rating: "8.0",
        genres: ["Action", "Thriller"],
        source: "tmdb",
      }),
    });
  });
}

const PAGES = [
  { name: "movies", path: "/app/movies" },
  { name: "series", path: "/app/series" },
  { name: "live", path: "/app/live" },
  { name: "movie-detail", path: "/app/movies/501" },
];

async function shot(page, file) {
  await page.waitForTimeout(1200);
  await page.screenshot({ path: file, fullPage: true });
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  for (const vp of VIEWPORTS) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.tv
        ? {
            userAgent:
              "Mozilla/5.0 (SmartTV; Linux) AppleWebKit/537.36 StreamlyAudit/1.0",
          }
        : {}),
    });
    const page = await context.newPage();
    await seedAuth(page);
    await wireMocks(page);
    if (vp.tv) {
      await page.addInitScript(() => {
        try {
          localStorage.setItem("iptv-tv-browser", "1");
          localStorage.setItem("iptv-living-room", "1");
        } catch {
          /* noop */
        }
      });
    }
    for (const p of PAGES) {
      await page.goto(`${BASE}${p.path}`, { waitUntil: "domcontentloaded" });
      const file = path.join(OUT, `${p.name}-${vp.name}.png`);
      await shot(page, file);
    }
    await context.close();
  }
  await browser.close();
  const manifest = { phase, base: BASE, capturedAt: new Date().toISOString(), viewports: VIEWPORTS.map((v) => v.name), pages: PAGES.map((p) => p.name) };
  await writeFile(path.join(OUT, "manifest.json"), JSON.stringify(manifest, null, 2));
  console.log(`Wrote screenshots to ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});