/**
 * WebKit iPhone: cookie-gated cross-origin embed stalls direct; same-site proxy progresses; sandbox blocks popups.
 */
import { webkit } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";

await import("./ensure-e2e-stream-account.mjs");

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const adminEmail =
  process.env.STREAMLY_ADMIN_EMAILS ??
  (process.env.E2E_EMAIL ?? "demo-admin@streamly.test");

const embedBase =
  process.env.EMBED_SCHEME === "https"
    ? "https://media.local:8443"
    : "http://media.local:8080";
const gatedTemplate = `${embedBase}/embed/gated/movie/{tmdb_id}`;

async function probeOrigin(url) {
  try {
    const r = await fetch(url, { redirect: "manual" });
    return r.status > 0 && r.status < 600;
  } catch {
    return false;
  }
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

async function waitForOrigin(url, attempts = 80) {
  for (let i = 0; i < attempts; i++) {
    if (await probeOrigin(url)) return;
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

const embedServer = spawn(process.execPath, [path.join(__dirname, "local-embed-repro-server.mjs")], {
  cwd: root,
  stdio: ["ignore", "pipe", "inherit"],
  env: process.env,
});
let embedReady = false;
embedServer.stdout.on("data", (chunk) => {
  if (String(chunk).includes("127.0.0.1")) embedReady = true;
});
await new Promise((resolve, reject) => {
  const t = setTimeout(() => reject(new Error("embed server timeout")), 15_000);
  const iv = setInterval(() => {
    if (embedReady) {
      clearInterval(iv);
      clearTimeout(t);
      resolve();
    }
  }, 50);
  embedServer.on("exit", (code) => {
    if (!embedReady) reject(new Error(`embed server exited ${code}`));
  });
});

const port = Number(process.env.E2E_PORT ?? 3042);
const origin = process.env.ORIGIN ?? `http://127.0.0.1:${port}`;
let appServer = null;
if (!process.env.ORIGIN && !(await probeOrigin(origin))) {
  if (!process.env.SKIP_E2E_BUILD) await run("npm", ["run", "build"]);
  appServer = spawn("npm", ["run", "start"], {
    cwd: root,
    stdio: ["ignore", "pipe", "inherit"],
    env: {
      ...process.env,
      PORT: String(port),
      STREAMLY_ADMIN_EMAILS: adminEmail,
      NEXT_PUBLIC_SITE_URL: origin,
      AUTH_URL: origin,
      NEXTAUTH_URL: origin,
    },
  });
  await waitForOrigin(origin);
}

process.env.ORIGIN = origin;
process.env.EMBED_SCHEME = embedBase.startsWith("https") ? "https" : "http";
await import("./seed-e2e-embed-config.mjs");

const email = process.env.E2E_EMAIL ?? "demo-admin@streamly.test";
const password = process.env.E2E_PASSWORD ?? "TestPass123!";

const browser = await webkit.launch({ headless: true });
const context = await browser.newContext({
  ...webkit.devices["iPhone 14"],
  ignoreHTTPSErrors: true,
});
await context.route(/\/api\/catalog\/metadata\b/, async (route) => {
  await route.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({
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
    }),
  });
});
await context.route(/\/api\/(xtream|vod\/catalog|stream)/, async (route) => {
  await route.fulfill({ status: 404, body: "" });
});

const page = await context.newPage();
let popupCount = 0;
page.on("popup", () => {
  popupCount += 1;
});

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
    const s = await fetch("/api/auth/session", { cache: "no-store" }).then((r) => r.json());
    return Boolean(s?.user?.email);
  });
  if (ok) break;
  await page.waitForTimeout(500);
}

await page.evaluate(async (gatedTemplate) => {
  await fetch("/api/admin/stream-sources", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      sources: [
        {
          id: "repro-embed",
          name: "Gated embed test",
          enabled: true,
          baseUrl: "",
          protocol: "embed_player",
          embedMovieUrlTemplate: gatedTemplate,
          embedTvUrlTemplate: gatedTemplate.replace("/movie/", "/tv/"),
          sortOrder: 0,
        },
      ],
    }),
  });
  await fetch("/api/admin/stream-sources/options", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ iptvFallbackEnabled: false, braveEmbedProxyEnabled: true }),
  });
  const me = await fetch("/api/auth/session").then((r) => r.json());
  await fetch("/api/admin/stream-sources/user-mode", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: me.user.id, enabled: true }),
  });
}, gatedTemplate);

await page.goto(`${origin}/app/movies/tt0137523`);
await page.waitForTimeout(2000);
await page.getByRole("button", { name: /^play$/i }).first().click({ timeout: 15000 });
await page.waitForTimeout(3000);

const iframeMeta = await page.evaluate(() => {
  const f = document.querySelector("iframe");
  return f
    ? {
        src: f.getAttribute("src") || "",
        sandbox: f.getAttribute("sandbox") || "",
      }
    : null;
});

if (!iframeMeta?.src.includes("/api/sources/embed-proxy/")) {
  throw new Error(`expected proxied iframe src, got ${iframeMeta?.src ?? "no iframe"}`);
}
if (/\ballow-popups\b/.test(iframeMeta.sandbox)) {
  throw new Error("sandbox must not include allow-popups");
}

await page.waitForTimeout(14_000);
const stall = await page.locator('[data-embed-stall=""]').count();
const openTop = await page.locator("[data-embed-open-player]").count();
const embedFrame = page.frames().find((f) => f.url().includes("embed-proxy"));
let marker = "";
try {
  marker = (await embedFrame?.locator("#embed-marker").textContent({ timeout: 2000 })) ?? "";
} catch {}
if (stall > 0 || openTop > 0) {
  throw new Error(`embed stalled (overlay=${stall}, openTop=${openTop}, marker=${marker.slice(0, 80)})`);
}
if (marker.includes("awaiting cookie")) {
  throw new Error("gated embed cookie never activated through proxy");
}
if (!marker.includes("LOCAL EMBED PLAYER")) {
  throw new Error(`unexpected embed marker: ${marker.slice(0, 120)}`);
}

if (popupCount > 0) {
  throw new Error(`unexpected popups: ${popupCount}`);
}

await browser.close();
if (appServer) appServer.kill("SIGTERM");
if (!embedServer.killed) embedServer.kill("SIGTERM");
console.log("WEBKIT EMBED PROXY OK");