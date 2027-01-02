import {
  MOCK_CLS_FAVORITES,
  MOCK_CLS_RECENTS,
  MOCK_CLS_VOD_RESUME,
} from "./round2-mock-cls-prefs.mjs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MOCK_AUTH_SESSION,
  MOCK_CREDS,
  MOCK_LIVE_CATEGORIES,
  MOCK_LIVE_STREAMS,
  MOCK_TMDB_CAST,
  mockCatalogMetadata,
  mockCatalogSourcesShelves,
  mockShortEpgListings,
  AUDIT_BACKDROP,
} from "./ui-audit-fixtures.mjs";

const round2Root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

export function encodeRound2SessionCookieValue() {
  const cookieModule = path.join(
    round2Root,
    "src/lib/auth-session-cookie.ts"
  );
  const snippet = `import { encodeLegacyPlainSessionCookie } from ${JSON.stringify(cookieModule)}; console.log(encodeLegacyPlainSessionCookie(${JSON.stringify(MOCK_CREDS)}));`;
  const r = spawnSync("npx", ["tsx", "-e", snippet], {
    cwd: round2Root,
    encoding: "utf8",
  });
  if (r.status !== 0) {
    throw new Error(r.stderr || "encodeRound2SessionCookieValue failed");
  }
  return r.stdout.trim();
}

export async function applyRound2SessionCookie(context, baseUrl) {
  const { hostname } = new URL(baseUrl);
  await context.addCookies([
    {
      name: "iptv-auth-sess",
      value: encodeRound2SessionCookieValue(),
      domain: hostname,
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
}

const poster = (n) => `/audit-fixtures/poster-${String(n).padStart(2, "0")}.png`;

function routingTarget(pageOrContext) {
  return typeof pageOrContext.route === "function"
    ? pageOrContext
    : pageOrContext;
}

export async function applyRound2Mocks(
  pageOrContext,
  { sourcesMode = true, mockAdminMe = true, noProvider = false } = {}
) {
  const routeOn = routingTarget(pageOrContext);
  await routeOn.route("**/api/iptv/session**", async (route) => {
    if (noProvider) {
      await route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: "No session" }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ creds: MOCK_CREDS }),
    });
  });
  await routeOn.route("**/api/auth/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(sourcesMode ? MOCK_AUTH_SESSION : null),
    });
  });
  if (mockAdminMe) {
    await routeOn.route("**/api/admin/me**", async (route) => {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ ok: true, admin: false }),
      });
    });
  }
  await routeOn.route("**/api/stream-sources/access**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        canUse: true,
        sourcesMode,
        grantedSources: [{ id: "audit", name: "Audit" }],
        iptvFallbackEnabled: true,
        ready: true,
      }),
    });
  });
  await routeOn.route("**/api/catalog-sources/shelves**", async (route) => {
    const kind = new URL(route.request().url()).searchParams.get("kind") ?? "movie";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(mockCatalogSourcesShelves(kind)),
    });
  });
  await routeOn.route("**/api/catalog-sources/search**", async (route) => {
    const q = new URL(route.request().url()).searchParams.get("q") ?? "";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        items: [
          {
            imdbId: "tt0468569",
            title: `Audit Batman Hit (${q})`,
            year: "2008",
            poster: poster(1),
          },
          {
            imdbId: "tt1345836",
            title: "Audit Dark Knight Rises",
            year: "2012",
            poster: poster(2),
          },
        ],
      }),
    });
  });
  await routeOn.route("**/api/catalog/metadata**", async (route) => {
    const url = route.request().url();
    const kind = url.includes("kind=series") ? "series" : "movie";
    const imdbId = new URL(url).searchParams.get("imdbId") ?? "tt0137523";
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...mockCatalogMetadata(kind, imdbId),
        background: AUDIT_BACKDROP,
      }),
    });
  });
  await routeOn.route("**/api/tmdb/credits**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ cast: MOCK_TMDB_CAST }),
    });
  });
  await routeOn.route("**/api/live/catalog/channels**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ streams: MOCK_LIVE_STREAMS.slice(0, 12) }),
    });
  });
  await routeOn.route("**/api/live/catalog/search**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ matches: MOCK_LIVE_STREAMS.slice(0, 6), scanPool: MOCK_LIVE_STREAMS }),
    });
  });
  await routeOn.route("**/api/live/catalog/on-air**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ matches: [] }),
    });
  });
  await routeOn.route("**/api/live/catalog**", async (route) => {
    const url = route.request().url();
    if (url.includes("channels") || url.includes("search")) return route.fallback();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        categories: MOCK_LIVE_CATEGORIES,
        streams: [],
      }),
    });
  });
  await routeOn.route("**/api/vod/items**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total: 0, offset: 0, limit: 48 }),
    });
  });
  await routeOn.route("**/api/series/items**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [], total: 0, offset: 0, limit: 48 }),
    });
  });
  await routeOn.route("**/api/browse-prefs**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ prefs: {} }),
    });
  });
  await routeOn.route("**/api/favorites**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ favorites: MOCK_CLS_FAVORITES }),
    });
  });
  await routeOn.route("**/api/watch-state**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ...MOCK_CLS_VOD_RESUME,
        recents: MOCK_CLS_RECENTS,
      }),
    });
  });
  await routeOn.route("**/api/provider-accounts**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ accounts: [] }),
    });
  });
  await routeOn.route("**/api/xtream**", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("action") === "get_short_epg") {
      const streamId = Number(url.searchParams.get("stream_id") || "1001");
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ epg_listings: mockShortEpgListings(streamId) }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ user_info: { status: "Active" }, server_info: {} }),
    });
  });
}

export async function seedRound2Browser(page, { tv = false, noProvider = false } = {}) {
  const liveRecent = {
    kind: "live",
    id: 1001,
    name: "Audit Channel 1",
    icon: "/audit-fixtures/poster-01.png",
    watchedAt: Date.now(),
    lastAt: Date.now(),
    addedAt: Date.now(),
  };
  await page.addInitScript(
    ({ tvMode, clsRecents, clsFavorites, liveRecent, skipProvider }) => {
      if (!skipProvider) {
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
      } else {
        localStorage.removeItem("iptv-auth");
      }
      localStorage.setItem(
        "iptv-prefs",
        JSON.stringify({
          state: {
            favorites: clsFavorites,
            recents: [...clsRecents, liveRecent],
            hideAdult: false,
            parentalUnlocked: false,
          },
          version: 8,
        })
      );
      if (tvMode) {
        localStorage.setItem("iptv-tv-browser", "1");
        localStorage.setItem("iptv-living-room", "1");
        localStorage.setItem("iptv-comfort-tv", "1");
      }
    },
    {
      tvMode: Boolean(tv),
      clsRecents: MOCK_CLS_RECENTS,
      clsFavorites: MOCK_CLS_FAVORITES,
      liveRecent,
      skipProvider: Boolean(noProvider),
    }
  );
}