#!/usr/bin/env node
/**
 * PR screenshots for VOD catalog enrichment + admin Sources panel.
 * Requires dev server with STREAMLY_ADMIN_EMAILS=screenshot@test.dev
 */
import { chromium, request as playwrightRequest } from "playwright";
import fs from "node:fs";
import path from "node:path";

const BASE = process.env.PW_BASE_URL || "http://127.0.0.1:3000";
const OUT = "/opt/cursor/artifacts";
const ADMIN_EMAIL = "screenshot@test.dev";
const ADMIN_PASSWORD = "ScreenshotTest1!";

fs.mkdirSync(OUT, { recursive: true });

const MOCK_CREDS = {
  server: "http://mock-panel.local",
  username: "demo",
  password: "demo",
};

const MOCK_MOVIE_INFO = {
  info: {
    name: "Mock Action One",
    plot: "Provider synopsis only.",
    genre: "Action",
    rating: "6.2",
    movie_image: "",
    tmdb_id: "278",
  },
  movie_data: {
    stream_id: 501,
    name: "Mock Action One",
    year: "2024",
    category_id: "10",
    container_extension: "mp4",
  },
};

const CATALOG_META = {
  kind: "movie",
  matched: true,
  imdbId: "tt0111161",
  tmdbId: "278",
  name: "The Shawshank Redemption",
  year: "1994",
  poster: "https://image.tmdb.org/t/p/w342/q6y0Go1tsGEsmtFryDOj3w2HO6M.jpg",
  background: "https://image.tmdb.org/t/p/w780/iNhqyRNXjFUYsmtFryDOj3w2HO6Qs.jpg",
  synopsis:
    "Imprisoned in the 1940s for the double murder of his wife and her lover, banker Andy Dufresne begins a new life at Shawshank prison.",
  rating: "8.7",
  genres: ["Drama", "Crime"],
  source: "cinemeta",
};

function authStoragePayload() {
  return JSON.stringify({
    state: { creds: MOCK_CREDS, account: { user_info: { status: "Active" } } },
    version: 1,
  });
}

async function seedAuth(page) {
  await page.addInitScript((payload) => {
    const creds = { server: "http://mock-panel.local", username: "demo", password: "demo" };
    const account = { user_info: { status: "Active" }, server_info: { time_now: "2026-06-13" } };
    try {
      localStorage.setItem("iptv-auth", payload);
      sessionStorage.setItem(
        "iptv-auth-bridge-v1",
        JSON.stringify({ creds, account, at: Date.now() })
      );
    } catch {
      /* noop */
    }
  }, authStoragePayload());
}

async function wireMocks(page) {
  await page.route("**/api/iptv/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ creds: MOCK_CREDS }),
    });
  });
  await page.route("**/api/catalog/metadata**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(CATALOG_META),
    });
  });
  await page.route("**/api/xtream**", async (route) => {
    const url = route.request().url();
    if (url.includes("get_vod_info")) {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(MOCK_MOVIE_INFO),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "{}",
    });
  });
}

async function ensureAdminUser(api) {
  await api.post(`${BASE}/api/auth/register`, {
    data: {
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      marketingOptIn: false,
    },
    failOnStatusCode: false,
  });
}

async function loginAdmin(api) {
  const csrfRes = await api.get(`${BASE}/api/auth/csrf`);
  const { csrfToken } = await csrfRes.json();
  const res = await api.post(`${BASE}/api/auth/callback/credentials`, {
    form: {
      csrfToken,
      email: ADMIN_EMAIL,
      password: ADMIN_PASSWORD,
      callbackUrl: `${BASE}/app`,
      json: "true",
    },
  });
  if (!res.ok()) {
    throw new Error(`Streamly sign-in HTTP ${res.status()}`);
  }
}

async function main() {
  const browser = await chromium.launch();
  const api = await playwrightRequest.newContext({ baseURL: BASE });
  await ensureAdminUser(api);
  await loginAdmin(api);
  const storage = await api.storageState();
  const context = await browser.newContext({
    viewport: { width: 1280, height: 900 },
    storageState: storage,
  });
  await api.dispose();
  const page = await context.newPage();
  await seedAuth(page);
  await wireMocks(page);

  await page.goto(`${BASE}/app/movies/501`, { waitUntil: "domcontentloaded" });
  await page.getByText("Catalog", { timeout: 15000 }).waitFor();
  await page.screenshot({
    path: path.join(OUT, "vod-catalog-movie-detail.png"),
    fullPage: true,
  });

  await page.goto(`${BASE}/app`, { waitUntil: "domcontentloaded" });
  await page.goto(`${BASE}/app/admin`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Sources" }).click({ timeout: 60000 });
  await page.getByText("Stream sources").waitFor();
  await page.screenshot({
    path: path.join(OUT, "admin-sources-panel.png"),
    fullPage: true,
  });

  await browser.close();
  console.log("Saved PR screenshots to", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});