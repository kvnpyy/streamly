#!/usr/bin/env node
/**
 * Healthy demo playback + TV expired-overlay focus (Playwright + Google Chrome).
 * Usage:
 *   LABEL=base P0_TEST_BASE_URL=http://127.0.0.1:3002 node scripts/playback-verify-pr38.mjs
 *   LABEL=branch RUN_TV=1 node scripts/playback-verify-pr38.mjs
 */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { setTimeout as delay } from "node:timers/promises";

const LABEL = process.env.LABEL ?? "branch";
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3001";
const OUT = "/opt/cursor/artifacts";
const RUN_TV = process.env.RUN_TV === "1" || LABEL === "branch";
const BROWSER = "chrome";

const DEMO = {
  server: "https://demo.iptvwebplayer.org",
  username: "demo",
  password: "streamlydemo",
};

const SAMSUNG_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";

function authStoragePayload(creds, account) {
  return JSON.stringify({
    state: { creds, account },
    version: 1,
  });
}

async function fetchDemoAccount() {
  const authRes = await fetch(`${BASE}/api/xtream?`, {
    headers: {
      "x-iptv-server": DEMO.server,
      "x-iptv-username": DEMO.username,
      "x-iptv-password": DEMO.password,
    },
  });
  if (!authRes.ok) {
    throw new Error(`demo authenticate ${authRes.status}`);
  }
  return authRes.json();
}

async function wireCommonMocks(page) {
  await page.route("**/api/auth/session**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "null",
    });
  });
  await page.route("**/api/discovery/**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ items: [] }),
    });
  });
  await page.route("**/api/favorites**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "[]" });
  });
  await page.route("**/api/watch-state**", async (route) => {
    await route.fulfill({ status: 200, contentType: "application/json", body: "{}" });
  });
}

async function seedDemoAuth(page, creds, account) {
  const payload = authStoragePayload(creds, account);
  await page.addInitScript(
    ({ payload, creds, account }) => {
      try {
        localStorage.setItem("iptv-auth", payload);
        sessionStorage.setItem(
          "iptv-auth-bridge-v1",
          JSON.stringify({ creds, account, at: Date.now() })
        );
        sessionStorage.removeItem("iptv-dismiss-tv-remote-hints");
      } catch {
        /* noop */
      }
    },
    { payload, creds, account }
  );
}

async function ensureIptvSessionCookie(page, creds) {
  await page.goto(`${BASE}/login`, { waitUntil: "domcontentloaded" });
  const status = await page.evaluate(
    async ({ BASE, creds }) => {
      const res = await fetch(`${BASE}/api/iptv/session`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ creds }),
      });
      return res.status;
    },
    { BASE, creds }
  );
  if (status !== 200) {
    throw new Error(`iptv session POST returned ${status}`);
  }
}

async function gotoLiveApp(page) {
  await page.goto(`${BASE}/app/live`, { waitUntil: "commit", timeout: 60000 });
  if (!/\/app\/live/.test(page.url())) {
    throw new Error(`Expected /app/live but at ${page.url()}`);
  }
  await page
    .locator('h1:not(.sr-only)', { hasText: "Live TV" })
    .first()
    .waitFor({ state: "visible", timeout: 60000 });
  await delay(600);
}

async function readVideo(page) {
  return page.evaluate(() => {
    const v = document.querySelector("video");
    const body = document.body?.innerText ?? "";
    return {
      hasVideo: !!v,
      readyState: v?.readyState ?? null,
      currentTime: v?.currentTime ?? null,
      videoWidth: v?.videoWidth ?? null,
      videoHeight: v?.videoHeight ?? null,
      networkState: v?.networkState ?? null,
      errorCode: v?.error?.code ?? null,
      errorMessage: v?.error?.message ?? null,
      paused: v?.paused ?? null,
      unableToPlayVisible: /Unable to play/i.test(body),
      playerErrorText: (() => {
        const m = body.match(/Unable to play[^\n]*/i);
        return m ? m[0] : null;
      })(),
      expiredVisible: /subscription expired/i.test(body),
    };
  });
}

async function playNorthfield(page) {
  const playBtn = page
    .getByRole("button", { name: /Play.*Northfield Cinema/i })
    .first();
  if (await playBtn.isVisible().catch(() => false)) {
    await playBtn.evaluate((el) => el.click());
  } else {
    const channel = page.getByText("Northfield Cinema").first();
    await channel.waitFor({ state: "visible", timeout: 60000 });
    await channel.click();
  }
  await page
    .locator("[data-player-controls], video")
    .first()
    .waitFor({ state: "attached", timeout: 30000 })
    .catch(() => {});
  const tap = page.getByText(/Tap to start/i);
  if (await tap.isVisible().catch(() => false)) {
    await page.locator("button").filter({ hasText: /Tap|sound/i }).first().click();
  }
}

async function playDemoChannel(page, errors) {
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(`console: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("requestfailed", (r) => {
    errors.push(
      `requestfailed: ${r.url().slice(0, 120)} ${r.failure()?.errorText ?? ""}`
    );
  });

  await gotoLiveApp(page);
  await playNorthfield(page);
  await delay(2500);
  const t0 = await readVideo(page);
  await delay(10000);
  const t10 = await readVideo(page);
  await page.screenshot({
    path: path.join(OUT, `healthy-demo-${LABEL}-${BROWSER}.png`),
    fullPage: false,
  });
  return { t0, t10 };
}

async function seedReviewExpired(page) {
  const reviewServer = `${BASE.replace(/\/+$/, "")}/api/review-panel`;
  const creds = {
    server: reviewServer,
    username: "samsung_review_expired",
    password: process.env.REVIEW_PANEL_PASSWORD ?? "StreamlyReview2026",
  };
  const authRes = await fetch(`${BASE}/api/xtream?`, {
    headers: {
      "x-iptv-server": creds.server,
      "x-iptv-username": creds.username,
      "x-iptv-password": creds.password,
    },
  });
  const account = await authRes.json();
  const payload = authStoragePayload(creds, account);
  await page.addInitScript(
    ({ payload, creds, account }) => {
      localStorage.setItem("iptv-auth", payload);
      sessionStorage.setItem(
        "iptv-auth-bridge-v1",
        JSON.stringify({ creds, account, at: Date.now() })
      );
    },
    { payload, creds, account }
  );
  return creds;
}

async function focusCheckAgainWithKeys(page) {
  for (let i = 0; i < 12; i++) {
    const active = await page.evaluate(() => {
      const el = document.activeElement;
      return el?.textContent?.includes("Check again") ?? false;
    });
    if (active) return true;
    await page.keyboard.press("Tab");
    await delay(120);
  }
  const checkBtn = page.getByRole("button", { name: /^Check again$/i });
  if (await checkBtn.isVisible().catch(() => false)) {
    await checkBtn.focus();
    return true;
  }
  return false;
}

async function tvFocusTest(page) {
  await wireCommonMocks(page);
  const expiredCreds = await seedReviewExpired(page);
  await ensureIptvSessionCookie(page, expiredCreds);
  await gotoLiveApp(page);
  const playBtn = page.getByRole("button", { name: /Play.*News 24/i }).first();
  await playBtn.waitFor({ state: "visible", timeout: 60000 });
  await playBtn.evaluate((el) => el.click());
  await page.getByRole("heading", { name: /subscription expired/i }).waitFor({
    timeout: 20000,
  });

  const focusedCheck = await focusCheckAgainWithKeys(page);
  const channelLabelBefore = await page.evaluate(() =>
    /News 24/i.test(document.body.innerText)
  );

  const checkAgain = page.getByRole("button", { name: /^Check again$/i });
  await checkAgain.focus();
  await page.keyboard.press("Enter");
  await page
    .getByText(/^Checking…$/i)
    .waitFor({ state: "visible", timeout: 8000 })
    .catch(() => {});
  await page
    .getByText(/^Checking…$/i)
    .waitFor({ state: "hidden", timeout: 20000 })
    .catch(() => {});
  await delay(500);

  const afterCheck = await page.evaluate(() => {
    const el = document.activeElement;
    return {
      activeTag: el?.tagName ?? "",
      activeText: el?.textContent?.trim().slice(0, 120) ?? "",
      activeIsCta: el?.hasAttribute("data-iptv-expired-cta") ?? false,
      checkAgainGone: !document.body.innerText.includes("Check again"),
    };
  });

  await page.keyboard.press("ArrowUp");
  await delay(400);
  await page.keyboard.press("ArrowDown");
  await delay(400);
  const channelAfterZap = await page.evaluate(() =>
    /News 24/i.test(document.body.innerText)
  );

  let ctaOpened = false;
  if (afterCheck.activeIsCta) {
    const popupPromise = page.waitForEvent("popup", { timeout: 8000 }).catch(() => null);
    await page.keyboard.press("Enter");
    const popup = await popupPromise;
    ctaOpened = popup != null;
    if (popup) await popup.close().catch(() => {});
  }

  await page.screenshot({
    path: path.join(OUT, "tv-expired-focus-after-check-chrome.png"),
  });

  return {
    ...afterCheck,
    focusedCheckAgainBeforeEnter: focusedCheck,
    channelLabelBefore,
    channelUnchanged: channelLabelBefore && channelAfterZap,
    ctaOpenedInNewContext: ctaOpened,
  };
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const account = await fetchDemoAccount();
  const creds = { ...DEMO };

  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--autoplay-policy=no-user-gesture-required"],
  });

  const errors = [];
  const desktop = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await desktop.newPage();
  await wireCommonMocks(page);
  await seedDemoAuth(page, creds, account);
  await ensureIptvSessionCookie(page, creds);
  const playback = await playDemoChannel(page, errors);

  const report = { label: LABEL, browser: BROWSER, base: BASE, playback, errors };
  fs.writeFileSync(
    path.join(OUT, `healthy-demo-${LABEL}-${BROWSER}.json`),
    JSON.stringify(report, null, 2)
  );
  console.log(JSON.stringify(report, null, 2));

  if (RUN_TV) {
    const tvCtx = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: SAMSUNG_UA,
    });
    const tvPage = await tvCtx.newPage();
    const tv = await tvFocusTest(tvPage);
    fs.writeFileSync(
      path.join(OUT, "tv-expired-focus-chrome.json"),
      JSON.stringify(tv, null, 2)
    );
    console.log("TV focus", JSON.stringify(tv, null, 2));
  }

  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});