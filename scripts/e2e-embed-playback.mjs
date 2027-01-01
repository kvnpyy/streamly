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

const CATALOG_META = {
  movieFightClub: {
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
  seriesBreakingBad: {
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
    seasons: [{ season: 1, episodeCount: 7 }],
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

async function mockIptv(context) {
  await context.route(/\/api\/catalog\/metadata\b/, async (route) => {
    const url = new URL(route.request().url());
    const imdbId = url.searchParams.get("imdbId") ?? "";
    const kind = url.searchParams.get("kind") ?? "";
  let body = { kind, matched: false, imdbId, tmdbId: null, name: "Unknown", year: null, poster: null, background: null, synopsis: "", rating: null, genres: [], source: "cinemeta" };
    if (imdbId === "tt0137523" || kind === "movie") body = CATALOG_META.movieFightClub;
    if (imdbId === "tt0903747" || kind === "series") body = CATALOG_META.seriesBreakingBad;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(body) });
  });
  await context.route(/\/api\/(xtream|vod\/catalog|series\/catalog|live\/catalog)/, async (route) => {
    const url = new URL(route.request().url());
    const action = url.searchParams.get("action");
    let body = { user_info: { username: "demo", status: "Active", auth: 1, max_connections: "1", is_trial: "0" }, server_info: { url: "iptv.repro.test" } };
    if (action === "get_vod_info") body = IPTV_MOVIE;
    else if (action === "get_series_info") body = { info: { name: "Breaking Bad", tmdb_id: "1396" }, episodes: { "1": [{ id: "5001", episode_num: 1, season: 1, title: "Pilot", container_extension: "mp4" }] } };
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
            embedMovieUrlTemplate: `${embedBase}/embed/movie/{tmdb_id}`,
            embedTvUrlTemplate: `${embedBase}/embed/tv/{tmdb_id}?season={season}&episode={episode}`,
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
  window.__iframeMounts = 0;
  const mo = new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.addedNodes) {
      if (n.nodeType !== 1) continue;
      if (n.tagName === "IFRAME") window.__iframeMounts++;
      if (n.querySelectorAll) window.__iframeMounts += n.querySelectorAll("iframe").length;
    }
  });
  document.addEventListener("DOMContentLoaded", () => mo.observe(document.documentElement, { childList: true, subtree: true }));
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
  await p.getByRole("button", { name: /^play/i }).first().click({ timeout: 15000 });
});
await runCase("iptv-id-movie", "/app/movies/101", async (p) => {
  await p.getByRole("button", { name: /^(play|resume)$/i }).first().click({ timeout: 15000 });
});

fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2));
console.log(JSON.stringify(results, null, 2));
async function layerCheck(page) {
  return page.evaluate(() => {
    const f = document.querySelector("iframe");
    const hit = (x, y) => {
      const el = document.elementFromPoint(x, y);
      return el ? el.tagName.toLowerCase() : null;
    };
    if (!f) return { iframe: false, videos: document.querySelectorAll("video").length };
    const r = f.getBoundingClientRect();
    return {
      iframe: true,
      center: hit(r.left + r.width / 2, r.top + r.height / 2),
      bottom: hit(r.left + r.width / 2, r.bottom - 24),
      videos: document.querySelectorAll("video").length,
      mounts: window.__iframeMounts,
      allow: f.getAttribute("allow"),
      allowFullScreen: f.hasAttribute("allowfullscreen"),
      loading: f.getAttribute("loading"),
      src: f.getAttribute("src"),
    };
  });
}

const extra = [];
{
  requests = [];
  await page.goto(`${origin}/app/movies/tt0137523`);
  await page.waitForTimeout(3000);
  await page.getByRole("button", { name: /^play$/i }).first().click({ timeout: 15000 });
  await page.waitForTimeout(4000);
  const layer = await layerCheck(page);
  const navs = [];
  page.on("framenavigated", (f) => { if (f !== page.mainFrame() && f.url() !== "about:blank") navs.push(f.url()); });
  const before = requests.length;
  await page.waitForTimeout(20000);
  const later = requests.slice(before);
  await page.screenshot({ path: `${outDir}/storm-20s.png` });
  extra.push({ name: "layer-and-storm", layer, laterRequests: later.length, later, navsAfterStart: navs.length });

  const spoof = await page.evaluate(() => {
    const f = document.querySelector("iframe");
    window.dispatchEvent(new MessageEvent("message", { data: { type: "error" }, origin: "https://evil.example", source: f?.contentWindow ?? null }));
    return Boolean(document.querySelector("[data-embed-failed]"));
  });
  extra.push({ name: "spoofed-origin", failedNote: spoof });
  const embedFrame = page.frames().find((f) => f !== page.mainFrame() && f.url().includes("/embed/"));
  if (embedFrame) await embedFrame.evaluate(() => parent.postMessage({ type: "error" }, "*"));
  await page.waitForTimeout(500);
  const trusted = await page.evaluate(() => Boolean(document.querySelector("[data-embed-failed]")));
  extra.push({ name: "trusted-error", failedNote: trusted });
}

async function setMode(enabled) {
  await page.evaluate(async (enabled) => {
    const me = await fetch("/api/auth/session").then((r) => r.json());
    await fetch("/api/admin/stream-sources/user-mode", {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ userId: me.user.id, enabled }),
    });
  }, enabled);
}

await setMode(false);
await page.goto(`${origin}/app/movies/101`);
await page.waitForTimeout(3500);
const moviePicker = await page.getByRole("button", { name: "Play from" }).count();
await page.getByRole("button", { name: /^(play|resume)$/i }).first().click({ timeout: 15000 });
await page.waitForTimeout(4000);
const modeOffAuto = await page.evaluate(() => ({ iframes: document.querySelectorAll("iframe").length, videos: document.querySelectorAll("video").length }));
await page.screenshot({ path: `${outDir}/mode-off-movie-auto.png` });
extra.push({ name: "mode-off-movie-auto", moviePicker, modeOffAuto });

await page.goto(`${origin}/app/movies/101`);
await page.waitForTimeout(3500);
const moviePicker2 = await page.getByRole("button", { name: "Play from" }).count();
if (moviePicker2 > 0) {
await page.getByRole("button", { name: "Play from" }).click({ timeout: 10000 });
await page.getByRole("menuitem", { name: /Local embed test/ }).click({ timeout: 5000 });
await page.waitForTimeout(4000);
}
const modeOffPick = await layerCheck(page);
await page.screenshot({ path: `${outDir}/mode-off-movie-pick.png` });
extra.push({ name: "mode-off-movie-pick", modeOffPick, moviePicker2 });

await page.goto(`${origin}/app/series/1`);
await page.waitForTimeout(3500);
const seriesPicker = await page.getByRole("button", { name: "Play from" }).count();
await page.screenshot({ path: `${outDir}/mode-off-series.png` });
if (seriesPicker) {
  await page.getByRole("button", { name: "Play from" }).click();
  await page.getByRole("menuitem", { name: /Local embed test/ }).click({ timeout: 5000 });
  await page.waitForTimeout(4000);
}
const seriesPick = await layerCheck(page);
await page.screenshot({ path: `${outDir}/mode-off-series-pick.png` });
extra.push({ name: "mode-off-series-pick", seriesPicker, seriesPick });
await setMode(true);
results.extra = extra;
fs.writeFileSync(`${outDir}/results.json`, JSON.stringify(results, null, 2));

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
const storm = extra.find((e) => e.name === "layer-and-storm");
if (!storm?.layer?.iframe) failures.push("layer: no iframe");
else {
  if (storm.layer.center !== "iframe") failures.push("layer: center hit " + storm.layer.center);
  if (storm.layer.bottom !== "iframe") failures.push("layer: bottom hit " + storm.layer.bottom);
  if (storm.layer.videos !== 0) failures.push("layer: video element still mounted");
  if (storm.layer.mounts !== 1) failures.push("storm: iframe mounts " + storm.layer.mounts);
  if (storm.layer.allow !== "autoplay; fullscreen; picture-in-picture; encrypted-media") failures.push("permissions: " + storm.layer.allow);
  if (!storm.layer.allowFullScreen) failures.push("permissions: allowFullScreen missing");
  if (storm.layer.src && /%7B|\{tmdb/.test(storm.layer.src)) failures.push("url: placeholder left in embed src");
}
if (storm && storm.later.some((u) => u.includes("resolve") || /\/api\/stream\?/.test(u))) failures.push("storm: repeated resolve or HLS traffic");
if (storm && storm.navsAfterStart !== 0) failures.push("storm: extra iframe navigations " + storm.navsAfterStart);
const spoofed = extra.find((e) => e.name === "spoofed-origin");
if (spoofed?.failedNote) failures.push("spoofed origin showed embed failure");
const trustedErr = extra.find((e) => e.name === "trusted-error");
if (!trustedErr?.failedNote) failures.push("trusted embed error did not show note");
const auto = extra.find((e) => e.name === "mode-off-movie-auto");
if (!auto?.moviePicker) failures.push("mode off: movie Play from missing");
if (auto?.modeOffAuto?.iframes) failures.push("mode off: auto play opened embed");
const pick = extra.find((e) => e.name === "mode-off-movie-pick");
if (!pick?.modeOffPick?.iframe) failures.push("mode off: picking embed did not open iframe");
const series = extra.find((e) => e.name === "mode-off-series-pick");
if (!series?.seriesPicker) failures.push("mode off: series Play from missing");
if (!series?.seriesPick?.iframe) failures.push("mode off: series embed pick did not open iframe");

if (failures.length) {
  console.error("E2E FAILED:\n" + failures.join("\n"));
  await browser.close();
  process.exit(1);
}
await browser.close();
console.log("E2E PASSED: embed played on all routes, no IPTV stream requests");
