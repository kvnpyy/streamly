#!/usr/bin/env node
/**
 * UI audit screenshots for Movies, Series, Live TV (desktop / mobile / TV).
 * Usage: node scripts/ui-audit-screenshots.mjs --phase before|after
 */
import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  MOCK_CREDS,
  MOCK_VOD_ITEMS,
  MOCK_VOD_SLIM,
  MOCK_SERIES_ITEMS,
  MOCK_SERIES_SLIM,
  MOCK_LIVE_STREAMS,
  MOCK_LIVE_CATEGORIES,
  mockVodDiscoveryShelves,
  mockLiveShelfBatch,
  mockCatalogMetadata,
  AUDIT_BACKDROP,
} from "./ui-audit-fixtures.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const phase = process.argv.includes("--phase")
  ? process.argv[process.argv.indexOf("--phase") + 1]
  : "after";
const OUT = path.join(process.cwd(), "docs", "ui-audit-screenshots", phase);

const VIEWPORTS = [
  { name: "desktop-1440", width: 1440, height: 900 },
  { name: "mobile-390", width: 390, height: 844 },
  { name: "tv-1920", width: 1920, height: 1080, tv: true },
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

async function seedAuth(page, tv) {
  await page.addInitScript(
    ({ payload, tvMode }) => {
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
        if (tvMode) {
          localStorage.setItem("iptv-tv-browser", "1");
          localStorage.setItem("iptv-living-room", "1");
          localStorage.setItem("iptv-comfort-tv", "1");
        }
      } catch {
        /* noop */
      }
    },
    { payload: authPayload(), tvMode: Boolean(tv) }
  );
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
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockVodDiscoveryShelves("movie")),
      });
      return;
    }
    if (url.includes("items") || url.includes("grid")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: MOCK_VOD_ITEMS,
          total: MOCK_VOD_ITEMS.length,
          offset: 0,
          limit: 120,
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...MOCK_VOD_SLIM,
        streams: MOCK_VOD_ITEMS,
      }),
    });
  });

  await page.route("**/api/series/**", async (route) => {
    const url = route.request().url();
    if (url.includes("discovery-shelves")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockVodDiscoveryShelves("series")),
      });
      return;
    }
    if (url.includes("items") || url.includes("grid")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: MOCK_SERIES_ITEMS,
          total: MOCK_SERIES_ITEMS.length,
          offset: 0,
          limit: 120,
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(MOCK_SERIES_SLIM),
    });
  });

  await page.route("**/api/live/catalog/shelf-batch**", async (route) => {
    const shelves = mockLiveShelfBatch(6);
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        shelves,
        nextOffset: shelves.length,
        hasMore: false,
        totalCategories: MOCK_LIVE_CATEGORIES.length,
      }),
    });
  });

  await page.route("**/api/live/catalog/shelves**", async (route) => {
    const shelves = {};
    for (const c of MOCK_LIVE_CATEGORIES) {
      const preview = MOCK_LIVE_STREAMS.filter(
        (s) => String(s.category_id) === String(c.category_id)
      );
      shelves[c.category_id] = { streams: preview, total: preview.length };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ shelves }),
    });
  });

  await page.route("**/api/live/catalog/channels**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ streams: MOCK_LIVE_STREAMS }),
    });
  });

  await page.route("**/api/live/catalog**", async (route) => {
    if (route.request().url().includes("channels")) return route.fallback();
    if (route.request().url().includes("shelf")) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: MOCK_LIVE_CATEGORIES,
        countByCategoryId: Object.fromEntries(
          MOCK_LIVE_CATEGORIES.map((c) => [String(c.category_id), 3])
        ),
        streams: MOCK_LIVE_STREAMS,
      }),
    });
  });

  await page.route("**/api/live/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ epg_listings: [] }),
    });
  });

  await page.route("**/api/discovery/**", async (route) => {
    const url = route.request().url();
    if (url.includes("trending-on-tv")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [],
          tvRegion: "All",
          tmdbCountry: "US",
        }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        movieTrending: [],
        tvTrending: [],
      }),
    });
  });

  await page.route("**/api/stream-sources/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ sourcesMode: false, canUseSources: false, ready: true }),
    });
  });

  await page.route("**/api/catalog/metadata**", async (route) => {
    const kind = route.request().url().includes("kind=series") ? "series" : "movie";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogMetadata(kind)),
    });
  });

  await page.route("**/player_api.php**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        info: {
          name: "Audit Film 1",
          plot: "Detail synopsis for audit.",
          genre: "Action, Drama",
          rating: "8.4",
          movie_image: MOCK_VOD_ITEMS[0].stream_icon,
          backdrop_path: [AUDIT_BACKDROP],
        },
        movie_data: {
          stream_id: 501,
          name: "Audit Film 1",
          year: "2024",
          category_id: "10",
          container_extension: "mp4",
        },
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
  await page.waitForTimeout(tvWait());
  await page.screenshot({ path: file, fullPage: true });
}

function tvWait() {
  return phase === "after" ? 2200 : 1800;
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
              "Mozilla/5.0 (SMART-TV; Linux; Tizen 6.0) AppleWebKit/537.36 StreamlyAudit/1.0",
            isMobile: false,
            hasTouch: false,
          }
        : {}),
    });
    const page = await context.newPage();
    await seedAuth(page, vp.tv);
    await wireMocks(page);
    for (const p of PAGES) {
      await page.goto(`${BASE}${p.path}`, { waitUntil: "networkidle", timeout: 60_000 }).catch(
        () => page.goto(`${BASE}${p.path}`, { waitUntil: "domcontentloaded" })
      );
      const err = await page.locator("text=Cannot read properties").count();
      if (err > 0) {
        throw new Error(`Page ${p.path} shows a runtime error at ${vp.name}`);
      }
      await shot(page, path.join(OUT, `${p.name}-${vp.name}.png`));
    }
    await context.close();
  }
  await browser.close();
  await writeFile(
    path.join(OUT, "manifest.json"),
    JSON.stringify(
      {
        phase,
        base: BASE,
        capturedAt: new Date().toISOString(),
        viewports: VIEWPORTS.map((v) => v.name),
        pages: PAGES.map((p) => p.name),
      },
      null,
      2
    )
  );
  console.log(`Wrote screenshots to ${OUT}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});