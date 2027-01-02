import { type ChildProcess, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:net";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium, type BrowserContext, type Page } from "playwright";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  EMBED_STAGE_DATA_ATTR,
  PLAYER_EMBED_PLAYBACK_ROOT_CLASS,
  TIZEN_SAMSUNG_BROWSER_UA,
  type EmbedCompositingViolation,
} from "./player-embed-compositing";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "../..");
let devPort = Number(process.env.PLAYER_EMBED_COMPOSITING_PORT ?? 0);
let origin =
  process.env.PLAYER_EMBED_COMPOSITING_ORIGIN ??
  (devPort ? `http://127.0.0.1:${devPort}` : "");

function freePort(): Promise<number> {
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

function killListenersOnPort(port: number): void {
  const r = spawnSync("lsof", ["-ti", `:${port}`], { encoding: "utf8" });
  for (const pid of (r.stdout ?? "").trim().split(/\s+/).filter(Boolean)) {
    spawnSync("kill", ["-9", pid], { stdio: "ignore" });
  }
}
const email = process.env.E2E_EMAIL ?? "demo-admin@streamly.test";
const password = process.env.E2E_PASSWORD ?? "TestPass123!";
const TV_VIEWPORT = { width: 1920, height: 1080 };

let devProcess: ChildProcess | null = null;

const CATALOG_MOVIE = {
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

async function loginPageReady(baseUrl: string): Promise<boolean> {
  try {
    const r = await fetch(`${baseUrl}/login`, {
      redirect: "manual",
      signal: AbortSignal.timeout(4000),
    });
    if (!r.ok) return false;
    const html = await r.text();
    return html.includes("Sign in");
  } catch {
    return false;
  }
}

async function waitForLoginPage(baseUrl: string, attempts = 240): Promise<void> {
  for (let i = 0; i < attempts; i++) {
    if (await loginPageReady(baseUrl)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for login page at ${baseUrl}`);
}

async function ensureE2eAccount(): Promise<void> {
  await import("../../scripts/ensure-e2e-stream-account.mjs");
}

async function startAppServerIfNeeded(): Promise<void> {
  if (process.env.PLAYER_EMBED_COMPOSITING_ORIGIN) {
    origin = process.env.PLAYER_EMBED_COMPOSITING_ORIGIN;
    if (!(await loginPageReady(origin))) {
      throw new Error(
        `PLAYER_EMBED_COMPOSITING_ORIGIN is set but ${origin}/login is not ready`
      );
    }
    return;
  }
  if (!origin) {
    devPort = devPort || (await freePort());
    origin = `http://127.0.0.1:${devPort}`;
  }
  if (await loginPageReady(origin)) return;

  if (!existsSync(path.join(root, ".next", "BUILD_ID"))) {
    throw new Error("Run npm run build before player embed compositing tests");
  }
  killListenersOnPort(devPort);
  const serverEnv = {
    ...process.env,
    PORT: String(devPort),
    STREAMLY_ADMIN_EMAILS: email,
    NEXT_PUBLIC_SITE_URL: origin,
    AUTH_URL: origin,
    NEXTAUTH_URL: origin,
  };
  devProcess = spawn("npm", ["run", "start"], {
    cwd: root,
    stdio: ["ignore", "pipe", "pipe"],
    env: serverEnv,
  });
  await waitForLoginPage(origin, 240);
}

function stopAppServer(): void {
  if (devProcess && !devProcess.killed) {
    devProcess.kill("SIGTERM");
  }
  devProcess = null;
}

async function mockCatalogAndIptv(context: BrowserContext): Promise<void> {
  await context.route(/\/api\/catalog\/metadata\b/, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(CATALOG_MOVIE),
    });
  });
  await context.route(/\/api\/(xtream|vod\/catalog|series\/catalog|live\/catalog)/, async (route) => {
    const url = new URL(route.request().url());
    const action = url.searchParams.get("action");
    let body: Record<string, unknown> = {
      user_info: { username: "demo", status: "Active", auth: 1 },
      server_info: { url: "iptv.repro.test" },
    };
    if (action === "get_vod_info") {
      body = {
        info: { name: "Fight Club", tmdb_id: "550", imdb_id: "tt0137523" },
        movie_data: {
          stream_id: 101,
          name: "Fight Club",
          container_extension: "mp4",
        },
      };
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify(body),
    });
  });
  await context.route(/\/api\/stream(\?|$)/, async (route) => {
    await route.fulfill({ status: 404, body: "" });
  });
}

async function seedAuthBridge(context: BrowserContext): Promise<void> {
  await context.addInitScript(() => {
    const creds = {
      server: "https://iptv.repro.test",
      username: "demo",
      password: "demo",
    };
    const account = {
      user_info: { status: "Active", max_connections: "1", is_trial: "0" },
      server_info: {},
    };
    try {
      localStorage.setItem(
        "iptv-auth",
        JSON.stringify({ state: { creds, account }, version: 1 })
      );
      sessionStorage.setItem(
        "iptv-auth-bridge-v1",
        JSON.stringify({ creds, account, at: Date.now() })
      );
    } catch {
      /* ignore */
    }
  });
}

async function login(page: Page): Promise<void> {
  await page.goto(`${origin}/login`, { waitUntil: "domcontentloaded", timeout: 60_000 });
  const streamlyForm = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Sign in", exact: true }) })
    .first();
  const emailField = streamlyForm.getByLabel("Email", { exact: true });
  await emailField.waitFor({ state: "visible", timeout: 60_000 });
  await emailField.fill(email);
  await streamlyForm.getByLabel("Password", { exact: true }).fill(password);
  await streamlyForm.getByRole("button", { name: "Sign in", exact: true }).click();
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

async function configureEmbedSource(page: Page): Promise<void> {
  const embedPage = `${origin}/embed-player-test.html`;
  await page.goto(`${origin}/app`, { waitUntil: "domcontentloaded" });
  await page.evaluate(async ({ embedMovieUrl, base }) => {
    const me = await fetch(`${base}/api/auth/session`).then((r) => r.json());
    await fetch(`${base}/api/admin/stream-sources`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sources: [
          {
            id: "compositing-test-embed",
            name: "Compositor test embed",
            enabled: true,
            baseUrl: "",
            protocol: "embed_player",
            embedMovieUrlTemplate: embedMovieUrl,
            embedTvUrlTemplate: embedMovieUrl,
            sortOrder: 0,
          },
        ],
      }),
    });
    await fetch(`${base}/api/admin/stream-sources/options`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ iptvFallbackEnabled: false }),
    });
    await fetch(`${base}/api/admin/stream-sources/user-mode`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: me.user.id, enabled: true }),
    });
  }, { embedMovieUrl: embedPage, base: origin });
}

async function embedAncestorCompositingViolations(
  page: Page
): Promise<EmbedCompositingViolation[]> {
  return page.evaluate((stageAttr) => {
    const iframe = document.querySelector(
      `[${stageAttr}] iframe`
    ) as HTMLIFrameElement | null;
    if (!iframe) {
      return [{ tag: "missing", prop: "transform", value: "no iframe" }];
    }
    const hits: EmbedCompositingViolation[] = [];
    let node: HTMLElement | null = iframe.parentElement;
    while (node) {
      const style = window.getComputedStyle(node);
      const tag = node.tagName.toLowerCase();
      if (style.transform && style.transform !== "none") {
        hits.push({ tag, prop: "transform", value: style.transform });
      }
      if (style.filter && style.filter !== "none") {
        hits.push({ tag, prop: "filter", value: style.filter });
      }
      if (style.willChange && style.willChange !== "auto") {
        hits.push({ tag, prop: "will-change", value: style.willChange });
      }
      node = node.parentElement;
    }
    return hits;
  }, EMBED_STAGE_DATA_ATTR);
}

describe("player embed compositing on Samsung Tizen TV layout", () => {
  beforeAll(async () => {
    await ensureE2eAccount();
    await startAppServerIfNeeded();
  }, 180_000);

  afterAll(() => {
    stopAppServer();
  });

  it(
    "Player applies the flatten class and leaves embed iframe ancestors compositor-flat on Tizen",
    async () => {
      const browser = await chromium.launch({
        headless: true,
        args: ["--no-sandbox", "--disable-gpu"],
      });
      try {
        const loginContext = await browser.newContext({ viewport: TV_VIEWPORT });
        await seedAuthBridge(loginContext);
        const loginPage = await loginContext.newPage();
        await login(loginPage);
        const storageState = await loginContext.storageState();
        await loginContext.close();

        const context = await browser.newContext({
          userAgent: TIZEN_SAMSUNG_BROWSER_UA,
          viewport: TV_VIEWPORT,
          deviceScaleFactor: 1,
          storageState,
        });
        await mockCatalogAndIptv(context);
        await seedAuthBridge(context);
        const page = await context.newPage();
        await configureEmbedSource(page);
        await page.goto(`${origin}/app/movies/tt0137523`, {
          waitUntil: "domcontentloaded",
        });
        await page
          .getByRole("button", { name: /^play$/i })
          .first()
          .click({ timeout: 30_000 });
        const rootShell = page.locator(`.${PLAYER_EMBED_PLAYBACK_ROOT_CLASS}`);
        await rootShell.waitFor({ state: "visible", timeout: 30_000 });
        await page.locator(`[${EMBED_STAGE_DATA_ATTR}] iframe`).waitFor({
          timeout: 20_000,
        });
        const violations = await embedAncestorCompositingViolations(page);
        expect(violations).toEqual([]);
        await context.close();
      } finally {
        await browser.close();
      }
    },
    120_000
  );
});