import { chromium } from "playwright";
import fs from "node:fs";

const origin = process.env.ORIGIN ?? "http://127.0.0.1:3100";
const email = process.env.E2E_EMAIL ?? "demo-admin@streamly.test";
const password = process.env.E2E_PASSWORD ?? "TestPass123!";
const tag = process.env.TAG ?? "before";
const embedScheme = process.env.EMBED_SCHEME ?? "https";
const outDir = process.env.OUT_DIR ?? `/workspace/streamly-embed-repro/shots-${tag}`;
fs.mkdirSync(outDir, { recursive: true });
const embedBase =
  embedScheme === "https" ? "https://media.local:8443" : "http://media.local:8080";

const IPTV_MOVIE = {
  info: {
    name: "Fight Club",
    movie_image: "",
    plot: "Local repro movie",
    tmdb_id: "550",
    imdb_id: "tt0137523",
    releasedate: "1999-10-15",
  },
  movie_data: {
    stream_id: 101,
    name: "Fight Club",
    year: "1999",
    container_extension: "mp4",
    category_id: "1",
  },
};

async function mockIptv(context) {
  await context.route(/\/api\/(xtream|vod\/catalog|series\/catalog|live\/catalog)/, async (route) => {
    const url = new URL(route.request().url());
    const action = url.searchParams.get("action");
    let body = { user_info: { username: "demo", status: "Active", auth: 1, max_connections: "1", is_trial: "0" }, server_info: { url: "iptv.repro.test" } };
    if (action === "get_vod_info") body = IPTV_MOVIE;
    else if (action === "get_series_info") body = { info: { name: "Show" }, episodes: {} };
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await context.route(/\/api\/stream(\?|$)/, async (route) => {
    await route.fulfill({ status: 404, body: "" });
  });
}

async function login(page) {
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
    if (ok) return;
    await page.waitForTimeout(500);
  }
  throw new Error("sign-in failed");
}

async function configure(page) {
  return page.evaluate(async (embedBase) => {
    const put = await fetch("/api/admin/stream-sources", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        sources: [
          {
            id: "repro-embed",
            name: "Local embed test",
            enabled: true,
            baseUrl: "",
            protocol: "embed_player",
            embedMovieUrlTemplate: `${embedBase}/embed/movie/{tmdbId}`,
            embedTvUrlTemplate: `${embedBase}/embed/tv/{tmdbId}/{season}/{episode}`,
            sortOrder: 0,
          },
        ],
      }),
    });
    const fb = await fetch("/api/admin/stream-sources/options", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ iptvFallbackEnabled: false }),
    });
    const me = await fetch("/api/auth/session").then((r) => r.json());
    const mode = await fetch("/api/admin/stream-sources/user-mode", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: me.user.id, enabled: true }),
    });
    const accessRes = await fetch("/api/stream-sources/access");
    const accessText = await accessRes.text();
    return { put: put.status, putBody: (await put.text()).slice(0, 300), fb: fb.status, mode: mode.status, modeBody: (await mode.text()).slice(0, 300), accessStatus: accessRes.status, access: accessText.slice(0, 300) };
  }, embedBase);
}

async function inspect(page, name, requests, consoleMsgs) {
  await page.waitForTimeout(6000);
  const frames = page.frames().filter((f) => f !== page.mainFrame());
  const frameInfo = [];
  for (const f of frames) {
    let marker = null;
    try {
      marker = await f.locator("#embed-marker").textContent({ timeout: 1500 });
    } catch {}
    frameInfo.push({ url: f.url(), marker });
  }
  const storage = await page.evaluate(() => ({ ls: localStorage.getItem("iptv-auth"), ss: sessionStorage.getItem("iptv-auth-bridge-v1") }));
  const dom = await page.evaluate(() => {
    const iframes = [...document.querySelectorAll("iframe")].map((i) => {
      const r = i.getBoundingClientRect();
      return { src: i.getAttribute("src"), w: Math.round(r.width), h: Math.round(r.height), sandbox: i.getAttribute("sandbox") };
    });
    const videos = [...document.querySelectorAll("video")].map((v) => ({
      src: v.currentSrc || v.getAttribute("src"),
      visible: getComputedStyle(v).opacity !== "0" && v.getBoundingClientRect().width > 0,
    }));
    const buttons = [...document.querySelectorAll("button")]
      .filter((b) => b.getBoundingClientRect().width > 0)
      .map((b) => (b.getAttribute("aria-label") || b.textContent || "").trim())
      .filter(Boolean)
      .slice(0, 25);
    const alerts = [...document.querySelectorAll('[role="alert"]')].map((a) => a.textContent?.trim());
    return { iframes, videos, buttons, alerts, via: document.body.innerText.match(/Playing via[^\n]*/)?.[0] ?? null };
  });
  await page.screenshot({ path: `${outDir}/${name}.png` });
  const iptv = requests.filter((u) => /\/api\/(stream|xtream|vod)/.test(u));
  return { name, storage, ...dom, frames: frameInfo, iptvRequests: iptv, resolveRequests: requests.filter((u) => u.includes("resolve")), console: consoleMsgs.slice(0, 15) };
}

const browser = await chromium.launch({
  headless: true, ...(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {}),
  args: [
    "--host-resolver-rules=MAP media.local 127.0.0.1",
    "--ignore-certificate-errors-spki-list=",
  ],
});
const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, ignoreHTTPSErrors: true });
await mockIptv(context);
await context.addInitScript(() => {
  const creds = { server: "https://iptv.repro.test", username: "demo", password: "demo" };
  const account = { user_info: { status: "Active", max_connections: "1", is_trial: "0" }, server_info: {} };
  try {
    localStorage.setItem("iptv-auth", JSON.stringify({ state: { creds, account }, version: 1 }));
    sessionStorage.setItem("iptv-auth-bridge-v1", JSON.stringify({ creds, account, at: Date.now() }));
  } catch {}
});
const page = await context.newPage();
let requests = [];
let consoleMsgs = [];
page.on("request", (r) => requests.push(`${r.method()} ${r.url()}`));
page.on("console", (m) => {
  if (["error", "warning"].includes(m.type())) consoleMsgs.push(`${m.type()}: ${m.text().slice(0, 300)}`);
});
page.on("pageerror", (e) => consoleMsgs.push("pageerror: " + String(e).slice(0, 300)));

await login(page);
const cfg = await configure(page);
const results = { cfg, cases: [] };

async function runCase(name, path, play) {
  requests = [];
  consoleMsgs = [];
  await page.goto(`${origin}${path}`);
  await page.waitForTimeout(3500);
  let note = "";
  try {
    await play(page);
  } catch (e) {
    note = "play failed: " + String(e).slice(0, 200);
  }
  const r = await inspect(page, name, requests, consoleMsgs);
  r.note = note;
  r.finalUrl = page.url();
  results.cases.push(r);
}

await runCase("catalog-movie", "/app/movies/tt0137523", async (p) => {
  await p.getByRole("button", { name: /^play$/i }).first().click({ timeout: 15000 });
});
await runCase("catalog-episode", "/app/series/tt0903747", async (p) => {
  await p.getByRole("button", { name: /^play$/i }).first().click({ timeout: 15000 });
});
await runCase("iptv-id-movie", "/app/movies/101", async (p) => {
  await p.getByRole("button", { name: /^(play|resume)$/i }).first().click({ timeout: 15000 });
});

fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
await browser.close();
const failures = [];
for (const c of results.cases) {
  const f = c.iframes[0];
  const loaded = c.frames.some((fr) => fr.marker && fr.marker.startsWith("LOCAL EMBED PLAYER"));
  if (!f) failures.push(c.name + ": no embed iframe rendered" + (c.note ? " (" + c.note.split("\n")[0] + ")" : ""));
  else if (!loaded) failures.push(c.name + ": embed iframe did not load");
  else if (f.w < 1000 || f.h < 500) failures.push(c.name + ": embed iframe not full-size");
  if (c.videos.some((v) => v.visible)) failures.push(c.name + ": HLS video element visible");
  if (!c.via) failures.push(c.name + ": missing Playing via label");
  if (c.iptvRequests.some((u) => /\/api\/stream\?/.test(u))) failures.push(c.name + ": IPTV stream requested with fallback off");
}
if (failures.length) {
  console.error("E2E FAILED:\n" + failures.join("\n"));
  process.exit(1);
}
console.log("E2E PASSED: embed played on all routes, no IPTV stream requests");
