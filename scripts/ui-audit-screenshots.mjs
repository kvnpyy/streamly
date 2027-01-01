#!/usr/bin/env node
/**
 * UI audit screenshots for Movies, Series, Live TV (desktop / mobile / TV).
 * Captures viewport-only PNGs (above-the-fold) unless --full-page is passed.
 *
 * Usage: node scripts/ui-audit-screenshots.mjs --phase before|after [--full-page]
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
  LIVE_COUNT_BY_CAT,
  mockVodDiscoveryShelves,
  mockLiveShelfBatch,
  mockCatalogMetadata,
  mockCatalogSourcesShelves,
  mockShortEpgListings,
  AUDIT_BACKDROP,
  MOCK_AUTH_SESSION,
  MOCK_TMDB_CAST,
} from "./ui-audit-fixtures.mjs";
import { assertUiAuditPage } from "./ui-audit-assertions.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const phase = process.argv.includes("--phase")
  ? process.argv[process.argv.indexOf("--phase") + 1]
  : "after";
const fullPage = process.argv.includes("--full-page");
const OUT = path.join(process.cwd(), "docs", "ui-audit-screenshots", phase);

const BROWSE_ACCOUNT_KEY = "http://mock-panel.local|demo";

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

function prefsPayload(extraBrowse = {}) {
  return JSON.stringify({
    state: {
      favorites: [],
      recents: [],
      browseByAccount: {
        [BROWSE_ACCOUNT_KEY]: {
          liveCategory: "all",
          liveView: "list",
          ...extraBrowse,
        },
      },
      hideAdult: false,
      parentalUnlocked: false,
    },
    version: 8,
  });
}

async function seedAuth(page, { tv, liveView = "list" }) {
  await page.addInitScript(
    ({ payload, prefs, tvMode }) => {
      try {
        localStorage.setItem("iptv-auth", payload);
        localStorage.setItem("iptv-prefs", prefs);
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
    {
      payload: authPayload(),
      prefs: prefsPayload({ liveView }),
      tvMode: Boolean(tv),
    }
  );
}

async function wireMocks(page, { sourcesMode = false } = {}) {
  await page.route("**/api/iptv/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ creds: MOCK_CREDS }),
    });
  });
  await page.route("**/api/auth/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(sourcesMode ? MOCK_AUTH_SESSION : null),
    });
  });

  await page.route("**/api/stream-sources/access**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        canUse: sourcesMode,
        sourcesMode,
        grantedSources: sourcesMode
          ? [{ id: "audit-source", name: "Audit source" }]
          : [],
        iptvFallbackEnabled: true,
      }),
    });
  });

  await page.route("**/api/xtream**", async (route) => {
    const url = new URL(route.request().url());
    const action = url.searchParams.get("action");
    if (action === "get_short_epg") {
      const streamId = Number(url.searchParams.get("stream_id") || "1001");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ epg_listings: mockShortEpgListings(streamId) }),
      });
      return;
    }
    if (action === "get_vod_info") {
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
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_info: { status: "Active" }, server_info: {} }),
    });
  });

  await page.route("**/api/vod/**", async (route) => {
    const url = route.request().url();
    if (url.includes("discovery-shelves")) {
      const kind = url.includes("series") ? "series" : "movie";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockVodDiscoveryShelves(kind)),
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
    const shelves = mockLiveShelfBatch(8);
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
    const url = new URL(route.request().url());
    const ids = url.searchParams.get("ids");
    let streams = MOCK_LIVE_STREAMS;
    if (ids) {
      const wanted = new Set(ids.split(",").map((x) => Number(x.trim())));
      streams = MOCK_LIVE_STREAMS.filter((s) => wanted.has(s.stream_id));
    }
    const categoryId = url.searchParams.get("categoryId");
    if (categoryId && categoryId !== "all") {
      streams = streams.filter((s) => String(s.category_id) === String(categoryId));
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ streams }),
    });
  });

  await page.route("**/api/live/catalog/search**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ matches: [], scanPool: MOCK_LIVE_STREAMS }),
    });
  });

  await page.route("**/api/live/catalog**", async (route) => {
    const url = route.request().url();
    if (url.includes("channels") || url.includes("shelf") || url.includes("search")) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: MOCK_LIVE_CATEGORIES,
        countByCategoryId: LIVE_COUNT_BY_CAT,
        streams: [],
      }),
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
      body: JSON.stringify({ movieTrending: [], tvTrending: [] }),
    });
  });

  await page.route("**/api/stream-sources/**", async (route) => {
    if (route.request().url().includes("/access")) {
      return route.fallback();
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ ok: true }),
    });
  });

  await page.route("**/api/tmdb/credits**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cast: MOCK_TMDB_CAST }),
    });
  });

  await page.route("**/api/catalog/metadata**", async (route) => {
    const url = route.request().url();
    const kind = url.includes("kind=series") ? "series" : "movie";
    const imdbId = new URL(url).searchParams.get("imdbId") ?? "tt1234567";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogMetadata(kind, imdbId)),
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
    await page.route("**/api/catalog-sources/shelves**", async (route) => {
      const kind = new URL(route.request().url()).searchParams.get("kind") ?? "movie";
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(mockCatalogSourcesShelves(kind)),
      });
    });
    await page.route("**/api/catalog-sources/search**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          items: [
            {
              imdbId: "tt0468569",
              title: "Audit Search Batman",
              year: "2008",
              poster: "/audit-fixtures/poster-01.png",
            },
          ],
        }),
      });
    });
  }
}

const PAGES = [
  { name: "home-sources", path: "/app", liveView: "list", sourcesMode: true },
  {
    name: "movies-sources",
    path: "/app/movies",
    liveView: "list",
    sourcesMode: true,
  },
  {
    name: "series-sources",
    path: "/app/series",
    liveView: "list",
    sourcesMode: true,
  },
  {
    name: "search-sources",
    path: "/app/search?q=batman",
    liveView: "list",
    sourcesMode: true,
  },
  { name: "movies", path: "/app/movies", liveView: "list", sourcesMode: false },
  { name: "series", path: "/app/series", liveView: "list", sourcesMode: false },
  { name: "live", path: "/app/live", liveView: "list", sourcesMode: false },
  { name: "live-guide", path: "/app/live", liveView: "guide", sourcesMode: false },
  { name: "movie-detail", path: "/app/movies/501", liveView: "list", sourcesMode: false },
  {
    name: "series-detail-sources",
    path: "/app/series/tt0903747",
    liveView: "list",
    sourcesMode: true,
  },
  {
    name: "movie-detail-sources",
    path: "/app/movies/tt0137523",
    liveView: "list",
    sourcesMode: true,
  },
];

async function waitForHeroArt(page) {
  await page
    .locator("[data-catalog-billboard-hero], [data-catalog-detail-hero]")
    .first()
    .waitFor({ state: "visible", timeout: 25_000 })
    .catch(() => undefined);
  await page
    .waitForFunction(
      () => {
        const section =
          document.querySelector("[data-catalog-billboard-hero]") ||
          document.querySelector("[data-catalog-detail-hero]");
        if (!section) return false;
        const img = section.querySelector(
          "[data-catalog-billboard-backdrop], [data-catalog-detail-backdrop]"
        );
        if (img instanceof HTMLImageElement && img.naturalWidth > 0) return true;
        const bg = getComputedStyle(section).backgroundImage;
        return (
          bg.includes("backdrop-hero") ||
          bg.includes("audit-fixtures/backdrop") ||
          bg.includes("audit-fixtures")
        );
      },
      { timeout: 25_000 }
    )
    .catch(() => undefined);
  await page.waitForTimeout(1200);
}

async function waitForFirstShelf(page) {
  await page
    .locator(
      '[data-home-section="trending-movies"] h2, [data-tv-shelf-row] h2, [data-catalog-more-like-this] h2'
    )
    .first()
    .waitFor({ state: "visible", timeout: 25_000 })
    .catch(() => undefined);
  await page.waitForTimeout(900);
}

async function assertScreenshotReady(page, pageName) {
  const state = await page.evaluate(() => {
    const spinners = document.querySelectorAll(".animate-spin").length;
    const heroImg = document.querySelector(
      "[data-catalog-billboard-backdrop], [data-catalog-detail-backdrop]"
    );
    const heroLoaded =
      heroImg instanceof HTMLImageElement && heroImg.naturalWidth > 8;
    const shelfHeading = document.querySelector(
      '[data-home-section="trending-movies"] h2, [data-tv-shelf-row] h2'
    );
    const hub = /Pick what to watch/i.test(document.body.textContent ?? "");
    return {
      spinners,
      heroLoaded,
      shelf: Boolean(shelfHeading?.textContent?.trim()),
      hub,
    };
  });
  if (pageName === "home-sources" && state.hub) {
    throw new Error("home-sources shows TvMainHub instead of Sources dashboard");
  }
  if (state.spinners > 0 && !state.heroLoaded && !state.shelf) {
    throw new Error(`Screenshot ${pageName} still mostly loading spinner`);
  }
}

async function shot(page, file) {
  await page.screenshot({ path: file, fullPage });
}

const IGNORE_CONSOLE = [
  /^Failed to load resource/i,
  /favicon\.ico/i,
];

function shouldIgnoreConsole(text) {
  return IGNORE_CONSOLE.some((re) => re.test(text));
}

async function main() {
  await mkdir(OUT, { recursive: true });
  const browser = await chromium.launch();
  const allIssues = [];
  for (const vp of VIEWPORTS) {
    for (const p of PAGES) {
      const consoleErrors = [];
      const pageErrors = [];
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
      page.on("console", (msg) => {
        if (msg.type() === "error" && !shouldIgnoreConsole(msg.text())) {
          consoleErrors.push(`[${vp.name}/${p.name}] ${msg.text()}`);
        }
      });
      page.on("pageerror", (err) => {
        pageErrors.push(`[${vp.name}/${p.name}] ${err.message}`);
      });
      await seedAuth(page, { tv: vp.tv, liveView: p.liveView });
      await wireMocks(page, { sourcesMode: p.sourcesMode });
      await page.goto(`${BASE}${p.path}`, { waitUntil: "load", timeout: 60_000 });
      await page.waitForLoadState("networkidle", { timeout: 20_000 }).catch(() => undefined);
      const err = await page.locator("text=Cannot read properties").count();
      if (err > 0) {
        throw new Error(`Page ${p.path} shows a runtime error at ${vp.name}`);
      }
      if (
        [
          "movies",
          "series",
          "movies-sources",
          "series-sources",
          "home-sources",
          "live",
          "movie-detail",
          "series-detail-sources",
          "movie-detail-sources",
        ].includes(p.name)
      ) {
        await waitForHeroArt(page);
        await waitForFirstShelf(page);
      }
      if (p.name === "movie-detail-sources" || p.name === "series-detail-sources") {
        await page
          .locator("[data-catalog-cast-row] figure, [data-catalog-cast-row] .chip")
          .first()
          .waitFor({ state: "attached", timeout: 20_000 })
          .catch(() => undefined);
      }
      if (p.name === "movie-detail-sources") {
        await page
          .locator("[data-catalog-cast-row]")
          .scrollIntoViewIfNeeded({ timeout: 15_000 })
          .catch(() => undefined);
        await page.waitForTimeout(1000);
      }
      if (p.name === "live" || p.name === "live-guide") {
        await page
          .getByRole("heading", { name: /Audit Channel 1/i })
          .first()
          .waitFor({ state: "visible", timeout: 25_000 })
          .catch(() => undefined);
        await page.waitForTimeout(p.liveView === "guide" ? 2800 : 2000);
      } else {
        await page.waitForTimeout(1800);
      }

      const skipAssert = process.env.UI_AUDIT_SKIP_ASSERTIONS === "1";
      const assertIssues = skipAssert
        ? []
        : await assertUiAuditPage(page, {
            pageName: p.name,
            viewportHeight: vp.height,
          });
      if (!skipAssert && consoleErrors.length) {
        allIssues.push(...consoleErrors);
      }
      if (!skipAssert && pageErrors.length) {
        allIssues.push(...pageErrors.map((e) => `pageerror: ${e}`));
      }
      if (assertIssues.length) {
        allIssues.push(...assertIssues.map((i) => `[${vp.name}/${p.name}] ${i}`));
      }

      if (!skipAssert) await assertScreenshotReady(page, p.name);
      await shot(page, path.join(OUT, `${p.name}-${vp.name}.png`));
      if (p.name === "home-sources") {
        await page.evaluate(() => {
          window.scrollTo({ top: Math.min(900, document.body.scrollHeight), behavior: "instant" });
        });
        await page.waitForTimeout(900);
        await shot(
          page,
          path.join(OUT, `${p.name}-scrolled-${vp.name}.png`)
        );
      }
      await context.close();
    }
  }
  await browser.close();

  if (allIssues.length) {
    console.error("UI audit assertions failed:\n" + allIssues.join("\n"));
    process.exit(1);
  }
  await writeFile(
    path.join(OUT, "manifest.json"),
    JSON.stringify(
      {
        phase,
        base: BASE,
        capturedAt: new Date().toISOString(),
        viewportOnly: !fullPage,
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