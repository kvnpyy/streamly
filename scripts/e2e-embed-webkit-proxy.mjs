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

function ensureMediaLocalHosts() {
  try {
    const hosts = fs.readFileSync("/etc/hosts", "utf8");
    if (!/\bmedia\.local\b/.test(hosts)) {
      spawnSync("sudo", ["sh", "-c", 'echo "127.0.0.1 media.local" >> /etc/hosts'], {
        stdio: "inherit",
      });
    }
  } catch (err) {
    throw new Error(
      `media.local hosts entry required for embed proxy SSRF-safe upstream (${err instanceof Error ? err.message : err})`
    );
  }
}

ensureMediaLocalHosts();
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

  const origin = process.env.ORIGIN ?? `http://127.0.0.1:${appPort}`;
  if (!process.env.ORIGIN && !(await probeOrigin(origin))) {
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
        NEXT_PUBLIC_SITE_URL: origin,
        AUTH_URL: origin,
        NEXTAUTH_URL: origin,
        SQLITE_PATH: process.env.SQLITE_PATH,
        DATABASE_URL: process.env.DATABASE_URL ?? `file:${process.env.SQLITE_PATH}`,
      },
    });
    await waitForOrigin(origin);
  }

  process.env.ORIGIN = origin;
  process.env.EMBED_SCHEME = "http";
  process.env.EMBED_REPRO_HTTP_BASE = embedBase;
  process.env.EMBED_REPRO_GATED = "1";
  process.env.EMBED_REPRO_PROXY = "1";
  await import("./seed-e2e-embed-config.mjs");

  const email = process.env.E2E_EMAIL ?? "demo-admin@streamly.test";
  const password = process.env.E2E_PASSWORD ?? "TestPass123!";

  browser = await webkit.launch({ headless: true });
  const iphone = devices["iPhone 14"];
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
  let popupCount = 0;
  page.on("popup", () => {
    popupCount += 1;
  });

  const assertProxiedEmbed = async (label) => {
    await page.locator('iframe[src*="embed-proxy"]').first().waitFor({
      state: "attached",
      timeout: 20000,
    });
    const iframeMeta = await page.evaluate(() => {
      const f = document.querySelector('iframe[src*="embed-proxy"]');
      return f
        ? { src: f.getAttribute("src") || "", sandbox: f.getAttribute("sandbox") || "" }
        : null;
    });
    if (!iframeMeta?.src.includes("/api/sources/embed-proxy/")) {
      throw new Error(
        `${label}: expected proxied iframe src, got ${iframeMeta?.src ?? "no iframe"}`
      );
    }
    if (/\ballow-popups\b/.test(iframeMeta.sandbox)) {
      throw new Error(`${label}: sandbox must not include allow-popups`);
    }
    await page.waitForFunction(
      () => {
        const f = document.querySelector('iframe[src*="embed-proxy"]');
        if (!f) return false;
        try {
          const t = f.contentDocument?.getElementById("embed-marker")?.textContent ?? "";
          return t.includes("LOCAL EMBED PLAYER") && !t.includes("awaiting cookie");
        } catch {
          return false;
        }
      },
      { timeout: 25000 }
    );
    const snapshot = await page.evaluate(() => {
      const f = document.querySelector('iframe[src*="embed-proxy"]');
      let marker = "";
      let frameHref = "";
      try {
        marker = f?.contentDocument?.getElementById("embed-marker")?.textContent ?? "";
        frameHref = f?.contentWindow?.location?.href ?? "";
      } catch {}
      return { marker, frameHref, stall: document.querySelector('[data-embed-stall=""]') != null };
    });
    if (!snapshot.frameHref.includes("/api/sources/embed-proxy/")) {
      throw new Error(
        `${label}: embed navigated outside proxy (${snapshot.frameHref.slice(0, 140)})`
      );
    }
    await page.waitForTimeout(14_000);
    const stall = await page.locator('[data-embed-stall=""]').count();
    if (stall > 0) {
      throw new Error(`${label}: stall overlay (marker=${snapshot.marker.slice(0, 80)})`);
    }
  };

  await page.goto(`${origin}/login`);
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
    if (ok) break;
    await page.waitForTimeout(500);
  }

  for (let navTry = 0; navTry < 3; navTry++) {
    try {
      await page.goto(`${origin}/app/movies/tt0137523`, {
        waitUntil: "domcontentloaded",
        timeout: 30000,
      });
      await page.waitForURL(/\/app\/movies\/tt0137523/, { timeout: 15000 });
      break;
    } catch (err) {
      if (navTry === 2) throw err;
      await page.waitForTimeout(800);
    }
  }
  await page.getByRole("button", { name: /^play$/i }).first().click({ timeout: 25000 });
  await page.waitForTimeout(2000);
  await assertProxiedEmbed("catalog-movie");

  await page.goto(`${origin}/app/series/tt0903747`);
  await page
    .getByRole("button", { name: /^play s1 e1$/i })
    .first()
    .click({ timeout: 25000 });
  await page.waitForTimeout(2000);
  await assertProxiedEmbed("catalog-series");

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