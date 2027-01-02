/**
 * WebKit iPhone: proxied cookie-gated embed survives location.reload().
 */
import { createServer } from "node:net";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { devices, webkit } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const isolatedDb = path.join(root, "data", `e2e-webkit-${process.pid}.db`);
if (!process.env.SQLITE_PATH) {
  process.env.SQLITE_PATH = isolatedDb;
  process.env.DATABASE_URL = `file:${isolatedDb}`;
  fs.mkdirSync(path.dirname(isolatedDb), { recursive: true });
}
const adminEmail =
  process.env.STREAMLY_ADMIN_EMAILS ??
  (process.env.E2E_EMAIL ?? "demo-admin@streamly.test");

function freePort() {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.listen(0, "127.0.0.1", () => {
      const addr = srv.address();
      const port = typeof addr === "object" && addr ? addr.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
    srv.on("error", reject);
  });
}

async function probeOrigin(url) {
  try {
    const r = await fetch(url, { redirect: "manual" });
    return r.status > 0 && r.status < 600;
  } catch {
    return false;
  }
}

async function waitForOrigin(url, attempts = 80) {
  for (let i = 0; i < attempts; i++) {
    if (await probeOrigin(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

function run(cmd, args, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))
    );
  });
}

function killQuiet(child) {
  if (child && !child.killed) {
    try {
      child.kill("SIGTERM");
    } catch {}
  }
}

const dbPush = spawnSync("npm", ["run", "db:push"], {
  cwd: root,
  stdio: "inherit",
  env: process.env,
});
if (dbPush.status !== 0) {
  console.error("db:push failed");
  process.exit(dbPush.status ?? 1);
}

await import("./ensure-e2e-stream-account.mjs");

const embedHttpPort =
  Number(process.env.EMBED_HTTP_PORT) || (await freePort());
const embedHttpsPort =
  Number(process.env.EMBED_HTTPS_PORT) || (await freePort());
const appPort = Number(process.env.E2E_PORT) || (await freePort());

function ensureReproHosts() {
  const needed = ["media.local", "app.repro.test", "embed.repro.test"];
  try {
    const hosts = fs.readFileSync("/etc/hosts", "utf8");
    const missing = needed.filter((h) => !new RegExp(`\\b${h.replace(".", "\\.")}\\b`).test(hosts));
    for (const h of missing) {
      spawnSync("sudo", ["sh", "-c", `echo "127.0.0.1 ${h}" >> /etc/hosts`], {
        stdio: "inherit",
      });
    }
  } catch (err) {
    throw new Error(
      `hosts entries required for embed e2e (${err instanceof Error ? err.message : err})`
    );
  }
}

ensureReproHosts();
const embedBase = `http://media.local:${embedHttpPort}`;

const CATALOG_META = {
  movie: {
    kind: "movie",
    matched: true,
    imdbId: "tt0137523",
    tmdbId: "550",
    name: "Fight Club",
    year: "1999",
    poster: null,
    background: null,
    synopsis: "Test",
    rating: null,
    genres: [],
    source: "tmdb",
  },
  series: {
    kind: "series",
    matched: true,
    imdbId: "tt0903747",
    tmdbId: "1396",
    name: "Breaking Bad",
    year: "2008",
    poster: null,
    background: null,
    synopsis: "Test",
    rating: null,
    genres: [],
    source: "tmdb",
    seasons: [{ season: 1, episodeCount: 1 }],
    episodes: [
      {
        season: 1,
        episode: 1,
        title: "Pilot",
        imdbId: "tt0959631",
        tmdbId: "62085",
        overview: "",
        runtime: null,
        still: null,
        released: "2008-01-20",
      },
    ],
  },
};

async function mockCatalogApi(context) {
  await context.route(/\/api\/catalog\/metadata\b/, async (route) => {
    const url = new URL(route.request().url());
    const imdbId = url.searchParams.get("imdbId") ?? "";
    const kind = url.searchParams.get("kind") ?? "";
    let body = {
      kind,
      matched: false,
      imdbId: imdbId || null,
      tmdbId: null,
      name: null,
      year: null,
      poster: null,
      background: null,
      synopsis: "",
      rating: null,
      genres: [],
      source: "none",
    };
    if (imdbId === "tt0137523" || (kind === "movie" && imdbId)) body = CATALOG_META.movie;
    if (imdbId === "tt0903747" || kind === "series") body = CATALOG_META.series;
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
  await context.route(/\/api\/(xtream|vod\/catalog|series\/catalog|stream)(\?|$)/, async (route) => {
    await route.fulfill({ status: 404, body: "" });
  });
}

let embedServer = null;
let appServer = null;
let browser = null;

try {
  const install = spawnSync(
    "npx",
    ["playwright", "install", "webkit"],
    { cwd: root, stdio: "pipe", encoding: "utf8" }
  );
  if (install.status !== 0) {
    throw new Error(
      `playwright install webkit failed:\n${install.stderr || install.stdout}`
    );
  }

  embedServer = spawn(
    process.execPath,
    [path.join(__dirname, "local-embed-repro-server.mjs")],
    {
      cwd: root,
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        EMBED_HTTP_PORT: String(embedHttpPort),
        EMBED_HTTPS_PORT: String(embedHttpsPort),
      },
    }
  );

  let embedReady = false;
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("embed server timeout")), 15_000);
    embedServer.stdout.on("data", (chunk) => {
      if (String(chunk).includes("127.0.0.1")) embedReady = true;
    });
    embedServer.on("error", reject);
    embedServer.on("exit", (code) => {
      if (!embedReady) reject(new Error(`embed server exited ${code}`));
    });
    const iv = setInterval(() => {
      if (embedReady) {
        clearInterval(iv);
        clearTimeout(t);
        resolve();
      }
    }, 50);
  });

  const appOrigin = process.env.APP_ORIGIN ?? `http://app.repro.test:${appPort}`;
  const embedProxyOrigin =
    process.env.EMBED_PROXY_ORIGIN_E2E ?? `http://embed.repro.test:${appPort}`;
  const probeOriginUrl = process.env.ORIGIN ?? appOrigin;

  if (!process.env.ORIGIN && !(await probeOrigin(probeOriginUrl))) {
    if (!process.env.SKIP_E2E_BUILD) {
      await run("npm", ["run", "build"]);
    }
    appServer = spawn("npm", ["run", "start"], {
      cwd: root,
      stdio: ["ignore", "pipe", "inherit"],
      env: {
        ...process.env,
        PORT: String(appPort),
        STREAMLY_ADMIN_EMAILS: adminEmail,
        NEXT_PUBLIC_SITE_URL: appOrigin,
        STREAMLY_PUBLIC_ORIGIN: appOrigin,
        AUTH_URL: appOrigin,
        NEXTAUTH_URL: appOrigin,
        EMBED_PROXY_ORIGIN: embedProxyOrigin,
        SQLITE_PATH: process.env.SQLITE_PATH,
        DATABASE_URL: process.env.DATABASE_URL ?? `file:${process.env.SQLITE_PATH}`,
      },
    });
    await waitForOrigin(probeOriginUrl);
    await waitForOrigin(embedProxyOrigin);
  }

  process.env.ORIGIN = appOrigin;
  process.env.EMBED_SCHEME = "http";
  process.env.EMBED_REPRO_HTTP_BASE = embedBase;
  process.env.EMBED_REPRO_PROXY = "1";

  const email = process.env.E2E_EMAIL ?? "demo-admin@streamly.test";
  const password = process.env.E2E_PASSWORD ?? "TestPass123!";

  browser = await webkit.launch({ headless: true });
  const iphone = devices["iPhone 14"];

  function seedDb(mode) {
    const r = spawnSync(process.execPath, [path.join(__dirname, "seed-e2e-embed-config.mjs")], {
      cwd: root,
      stdio: "inherit",
      env: { ...process.env, EMBED_REPRO_MODE: mode },
    });
    if (r.status !== 0) throw new Error(`seed failed for mode=${mode}`);
  }

  async function freshContext() {
    const context = await browser.newContext({
      ...iphone,
      userAgent: iphone.userAgent,
      viewport: iphone.viewport,
      deviceScaleFactor: iphone.deviceScaleFactor,
      isMobile: iphone.isMobile,
      hasTouch: iphone.hasTouch,
      ignoreHTTPSErrors: true,
    });
    await mockCatalogApi(context);
    const page = await context.newPage();
    page.on("popup", () => {
      popupCount += 1;
    });
    return { context, page };
  }

  async function gotoMovieDetail(page) {
    for (let navTry = 0; navTry < 3; navTry++) {
      try {
        await page.goto(`${appOrigin}/app/movies/tt0137523`, {
          waitUntil: "domcontentloaded",
          timeout: 30000,
        });
        await page.waitForURL(/\/app\/movies\/tt0137523/, { timeout: 15000 });
        return;
      } catch (err) {
        if (navTry === 2) throw err;
        await page.waitForTimeout(800);
      }
    }
  }

  async function login(page) {
    await page.goto(`${appOrigin}/login`);
    const form = page
      .locator("form")
      .filter({ has: page.getByRole("button", { name: "Sign in", exact: true }) })
      .last();
    await form.getByLabel("Email").fill(email);
    await form.getByLabel("Password", { exact: true }).fill(password);
    await form.getByRole("button", { name: "Sign in", exact: true }).click();
    for (let i = 0; i < 40; i++) {
      const ok = await page.evaluate(async () => {
        const s = await fetch("/api/auth/session", { cache: "no-store" }).then((r) =>
          r.json()
        );
        return Boolean(s?.user?.email);
      });
      if (ok) return;
      await page.waitForTimeout(500);
    }
    throw new Error("sign-in failed");
  }

  let popupCount = 0;

  const assertProxiedEmbed = async (page, label, opts = {}) => {
    const markerNeedle = opts.markerNeedle ?? "LOCAL EMBED PLAYER";
    const iframe = page.locator('iframe[src*="embed-proxy"]').first();
    await iframe.waitFor({ state: "attached", timeout: 20000 });
    const src = await iframe.getAttribute("src");
    if (!src?.includes("/api/sources/embed-proxy/")) {
      throw new Error(`${label}: expected proxied iframe, got ${src ?? "none"}`);
    }
    if (!src.includes("embed.repro.test")) {
      throw new Error(`${label}: iframe must load on separate embed host (got ${src.slice(0, 120)})`);
    }
    const sandbox = (await iframe.getAttribute("sandbox")) ?? "";
    if (/\ballow-popups\b/.test(sandbox)) {
      throw new Error(`${label}: sandbox must not include allow-popups`);
    }
    let frame = null;
    for (let i = 0; i < 60; i++) {
      frame = page.frames().find((f) => /embed-proxy/.test(f.url())) ?? null;
      if (frame) break;
      await page.waitForTimeout(500);
    }
    if (!frame) {
      const urls = page.frames().map((f) => f.url());
      throw new Error(`${label}: missing embed-proxy frame (frames=${urls.join("|")})`);
    }
    await frame.locator("#embed-marker").filter({ hasText: markerNeedle }).waitFor({
      timeout: 25000,
    });
    const marker = (await frame.locator("#embed-marker").textContent()) ?? "";
    if (marker.includes("/embed/stall/")) {
      throw new Error(`${label}: still on non-playing stall embed`);
    }
    if (marker.includes("awaiting cookie")) {
      throw new Error(`${label}: gated cookie never activated`);
    }
    if (!frame.url().includes("/api/sources/embed-proxy/")) {
      throw new Error(`${label}: frame left proxy (${frame.url().slice(0, 140)})`);
    }
    if (!opts.skipStallProbe) {
      await page.waitForTimeout(opts.shortStallProbe ? 6000 : 14_000);
      if (await page.locator('[data-embed-stall=""]').isVisible()) {
        throw new Error(`${label}: stall overlay after playback`);
      }
    }
  };

  await seedDb("setcookie-movie");
  {
    const { context, page } = await freshContext();
    await login(page);
    await gotoMovieDetail(page);
    await page.getByRole("button", { name: /^play$/i }).first().click({ timeout: 25000 });
    await assertProxiedEmbed(page, "cross-origin-setcookie-movie");
    await context.close();
  }

  await seedDb("gated-js-series");
  {
    const { context, page } = await freshContext();
    await login(page);
    await page.goto(`${appOrigin}/app/series/tt0903747`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page
      .getByRole("button", { name: /^play s1 e1$/i })
      .first()
      .click({ timeout: 25000 });
    await assertProxiedEmbed(page, "cross-origin-gated-js-series");
    await context.close();
  }

  await seedDb("dual");
  {
    const { context, page } = await freshContext();
    await login(page);
    await gotoMovieDetail(page);
    await page.getByRole("button", { name: /^play$/i }).first().click({ timeout: 25000 });
    await page.locator('iframe[src*="embed-proxy"]').first().waitFor({ timeout: 20000 });
    await page.locator('[data-embed-stall=""]').waitFor({ timeout: 40_000 });
    const nextBtn = page.getByRole("button", { name: /try another source/i });
    if ((await nextBtn.count()) === 0) {
      throw new Error("try-another-source-fallback: no Try another source control");
    }
    await nextBtn.click({ timeout: 15000 });
    await page.waitForTimeout(2000);
    await assertProxiedEmbed(page, "try-another-source-fallback", {
      markerNeedle: "/embed/gated/",
      skipStallProbe: true,
    });
    await context.close();
  }

  if (popupCount > 0) {
    throw new Error(`unexpected popups: ${popupCount}`);
  }

  console.log("WEBKIT EMBED PROXY OK");
} catch (err) {
  console.error(err instanceof Error ? err.message : err);
  process.exitCode = 1;
} finally {
  if (browser) await browser.close().catch(() => {});
  killQuiet(appServer);
  killQuiet(embedServer);
  if (process.env.SQLITE_PATH === isolatedDb) {
    try {
      fs.unlinkSync(isolatedDb);
    } catch {}
  }
}

process.exit(process.exitCode ?? 0);