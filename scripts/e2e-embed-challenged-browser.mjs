/**
 * Chromium/WebKit: Cloudflare-style 403 embed handoff → new-tab panel + localStorage persistence.
 * Env: PLAYWRIGHT_BROWSER=chromium|webkit (default chromium), OUT_DIR for screenshots.
 */
import { createServer } from "node:net";
import fs from "node:fs";
import path from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { chromium, devices, webkit } from "playwright";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const isolatedDb = path.join(root, "data", `e2e-cf-challenge-${process.pid}.db`);
if (!process.env.SQLITE_PATH) {
  process.env.SQLITE_PATH = isolatedDb;
  process.env.DATABASE_URL = `file:${isolatedDb}`;
  fs.mkdirSync(path.dirname(isolatedDb), { recursive: true });
}
const adminEmail =
  process.env.STREAMLY_ADMIN_EMAILS ??
  (process.env.E2E_EMAIL ?? "demo-admin@streamly.test");
const browserKind = (process.env.PLAYWRIGHT_BROWSER ?? "chromium").toLowerCase();
const outDir =
  process.env.OUT_DIR ??
  path.join(root, ".tmp", `embed-challenged-${browserKind}`);

const TIZEN_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/85.0.4183.93 TV Safari/537.36";
const STORAGE_KEY = "streamly_embed_challenged_v1";
const SOURCE_ID = "repro-cf-challenge";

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

const CATALOG_META = {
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
};

async function mockCatalogApi(context) {
  await context.route(/\/api\/catalog\/metadata\b/, async (route) => {
    const url = new URL(route.request().url());
    const imdbId = url.searchParams.get("imdbId") ?? "";
    let body = { ...CATALOG_META, matched: false, imdbId: imdbId || null, tmdbId: null, name: null };
    if (imdbId === "tt0137523") body = CATALOG_META;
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

const embedHttpPort = Number(process.env.EMBED_HTTP_PORT) || (await freePort());
const embedHttpsPort = Number(process.env.EMBED_HTTPS_PORT) || (await freePort());
const appPort = Number(process.env.E2E_PORT) || (await freePort());

ensureReproHosts();
const embedHttpsBase = `https://media.local:${embedHttpsPort}`;

let embedServer = null;
let appServer = null;
let browser = null;

fs.mkdirSync(outDir, { recursive: true });

try {
  const installArgs = ["playwright", "install", browserKind === "webkit" ? "webkit" : "chromium"];
  const install = spawnSync("npx", installArgs, {
    cwd: root,
    stdio: "pipe",
    encoding: "utf8",
  });
  if (install.status !== 0) {
    throw new Error(
      `playwright install failed:\n${install.stderr || install.stdout}`
    );
  }

  embedServer = spawn(process.execPath, [path.join(__dirname, "local-embed-repro-server.mjs")], {
    cwd: root,
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      EMBED_HTTP_PORT: String(embedHttpPort),
      EMBED_HTTPS_PORT: String(embedHttpsPort),
    },
  });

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
        // Self-signed local-ssl-proxy cert for media.local repro HTTPS embeds.
        NODE_TLS_REJECT_UNAUTHORIZED: "0",
      },
    });
    await waitForOrigin(probeOriginUrl);
    await waitForOrigin(embedProxyOrigin);
  }

  process.env.ORIGIN = appOrigin;
  process.env.EMBED_SCHEME = "https";
  // Seed template uses HTTPS; repro server presents localhost cert — Node fetch skips verify in e2e only.
  process.env.EMBED_REPRO_HTTP_BASE = embedHttpsBase;
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = "0";
  process.env.EMBED_REPRO_PROXY = "1";
  process.env.EMBED_REPRO_MODE = "cf-challenge";

  const seed = spawnSync(process.execPath, [path.join(__dirname, "seed-e2e-embed-config.mjs")], {
    cwd: root,
    stdio: "inherit",
    env: process.env,
  });
  if (seed.status !== 0) throw new Error("seed cf-challenge failed");

  const email = process.env.E2E_EMAIL ?? "demo-admin@streamly.test";
  const password = process.env.E2E_PASSWORD ?? "TestPass123!";

  const launcher = browserKind === "webkit" ? webkit : chromium;
  browser = await launcher.launch({ headless: true });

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

  async function gotoMovieDetail(page) {
    await page.goto(`${appOrigin}/app/movies/tt0137523`, {
      waitUntil: "domcontentloaded",
      timeout: 30000,
    });
    await page.waitForURL(/\/app\/movies\/tt0137523/, { timeout: 15000 });
  }

  async function clickPlay(page) {
    await page.getByRole("button", { name: /^play$/i }).first().click({ timeout: 25000 });
  }

  async function waitNewTabPanel(page) {
    await page.locator('[data-embed-new-tab-panel]').waitFor({
      state: "visible",
      timeout: 30_000,
    });
    await page.getByRole("button", { name: /play in new tab/i }).waitFor({
      timeout: 10_000,
    });
  }

  async function readChallengedMap(page) {
    return page.evaluate((key) => {
      try {
        return window.localStorage.getItem(key);
      } catch {
        return null;
      }
    }, STORAGE_KEY);
  }

  /** First play: handoff via proxy iframe → panel + localStorage */
  async function runFirstPlayScenario(contextOpts, shotLabel, pageRef = null) {
    const ownContext = pageRef == null;
    const context =
      pageRef?.context() ??
      (await browser.newContext({ ...contextOpts, ignoreHTTPSErrors: true }));
    if (ownContext) await mockCatalogApi(context);
    const page = pageRef ?? (await context.newPage());
    const proxyRequests = [];
    const onReq = (req) => {
      const u = req.url();
      if (u.includes("/api/sources/embed-proxy/")) proxyRequests.push(u);
    };
    page.on("request", onReq);
    if (ownContext) {
      await login(page);
      await gotoMovieDetail(page);
    }
    await clickPlay(page);
    await waitNewTabPanel(page);
    page.off("request", onReq);
    const raw = await readChallengedMap(page);
    if (!raw?.includes(SOURCE_ID)) {
      throw new Error(`${shotLabel}: localStorage missing ${SOURCE_ID} (got ${raw ?? "null"})`);
    }
    await page.screenshot({
      path: path.join(outDir, `${shotLabel}-${browserKind}.png`),
      fullPage: true,
    });
    if (ownContext) await context.close();
    return { proxyCount: proxyRequests.length, page, context };
  }

  /** Reload + second play in same session: zero proxy, panel immediate */
  async function runReloadSecondPlay(page) {
    await page.reload({ waitUntil: "domcontentloaded" });
    await page.waitForURL(/\/app\/movies\/tt0137523/, { timeout: 15000 });
    const proxyAfterPlay = [];
    const onReq = (req) => {
      if (req.url().includes("/api/sources/embed-proxy/")) {
        proxyAfterPlay.push(req.url());
      }
    };
    page.on("request", onReq);
    await clickPlay(page);
    await waitNewTabPanel(page);
    await page.waitForTimeout(400);
    page.off("request", onReq);
    if (proxyAfterPlay.length !== 0) {
      throw new Error(
        `second play: expected 0 embed-proxy requests, got ${proxyAfterPlay.length}: ${proxyAfterPlay.join(", ")}`
      );
    }
    const iframe = await page.locator('iframe[src*="embed-proxy"]').count();
    if (iframe !== 0) {
      throw new Error(`second play: proxy iframe should not mount (count=${iframe})`);
    }
    await page.screenshot({
      path: path.join(outDir, `second-play-no-proxy-${browserKind}.png`),
      fullPage: true,
    });
    fs.writeFileSync(
      path.join(outDir, `second-play-network-${browserKind}.txt`),
      `embed-proxy requests after reload+play: ${proxyAfterPlay.length}\n`,
      "utf8"
    );
  }

  async function runTvFocusScenario() {
    const iphone = devices["iPhone 14"];
    const context = await browser.newContext({
      userAgent: TIZEN_UA,
      viewport: { width: 1920, height: 1080 },
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: true,
      ignoreHTTPSErrors: true,
    });
    await mockCatalogApi(context);
    const page = await context.newPage();
    await login(page);
    await gotoMovieDetail(page);
    await clickPlay(page);
    await waitNewTabPanel(page);
    await page.waitForFunction(
      () =>
        document.documentElement.dataset.nativeTv === "true" ||
        document.documentElement.dataset.tv === "true",
      null,
      { timeout: 20_000 }
    );
    const playBtn = page.locator("[data-embed-new-tab-play]");
    await playBtn.waitFor({ state: "visible" });
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("ArrowUp");
    await playBtn.focus();
    await page.waitForFunction(
      () => document.activeElement?.getAttribute("data-embed-new-tab-play") === "",
      null,
      { timeout: 8000 }
    );
    const ring = await playBtn.evaluate((el) => {
      const style = window.getComputedStyle(el);
      return {
        outlineWidth: style.outlineWidth,
        outlineStyle: style.outlineStyle,
      };
    });
    if (ring.outlineWidth === "0px" || ring.outlineStyle === "none") {
      throw new Error(
        `TV focus ring not visible on Play in new tab (outline=${JSON.stringify(ring)})`
      );
    }
    await page.screenshot({
      path: path.join(outDir, `tv-panel-focus-${browserKind}.png`),
      fullPage: true,
    });
    await context.close();
  }

  const desktop = { viewport: { width: 1280, height: 720 } };
  const mobile = { ...devices["iPhone 14"], viewport: devices["iPhone 14"].viewport };

  {
    const ctx = await browser.newContext({ ...desktop, ignoreHTTPSErrors: true });
    await mockCatalogApi(ctx);
    const page = await ctx.newPage();
    await login(page);
    await gotoMovieDetail(page);
    const { proxyCount } = await runFirstPlayScenario(desktop, "desktop-panel", page);
    if (proxyCount < 1) {
      throw new Error(
        `first play: expected at least one embed-proxy handoff request, got ${proxyCount}`
      );
    }
    await runReloadSecondPlay(page);
    await ctx.close();
  }

  await runFirstPlayScenario(mobile, "mobile-panel");
  await runTvFocusScenario();

  console.log(`EMBED CF CHALLENGE E2E OK (${browserKind}) screenshots=${outDir}`);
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