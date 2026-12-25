#!/usr/bin/env node
/**
 * Screenshots for expired-subscription overlay (review panel fixture).
 * Run: node scripts/capture-expired-subscription-screenshots.mjs
 * Requires dev server at P0_TEST_BASE_URL (default http://127.0.0.1:3000).
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { setTimeout as delay } from "node:timers/promises";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const OUT = "/opt/cursor/artifacts";
const REVIEW_PASSWORD = "StreamlyReview2026";
const SAMSUNG_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";

const root = path.dirname(fileURLToPath(import.meta.url));
const partnerOfferPath = path.join(
  root,
  "../src/lib/iptv-subscription-partner-offer.ts"
);

const EXPIRED_CREDS = {
  server: `${BASE}/api/review-panel`,
  username: "samsung_review_expired",
  password: REVIEW_PASSWORD,
};

function authStorage(expiredAccount) {
  return JSON.stringify({
    state: {
      creds: EXPIRED_CREDS,
      account: expiredAccount,
    },
    version: 1,
  });
}

async function seedSession(page, expiredAccount) {
  await page.context().request.post(`${BASE}/api/iptv/session`, {
    data: { creds: EXPIRED_CREDS },
  });
  await page.addInitScript(
    ({ key, value }) => {
      localStorage.setItem(key, value);
    },
    { key: "iptv-auth", value: authStorage(expiredAccount) }
  );
}

async function openExpiredOverlay(page, expiredAccount) {
  await seedSession(page, expiredAccount);
  await page.goto(`${BASE}/app/live`, { waitUntil: "networkidle" });
  await delay(1500);
  const tile = page.locator('[data-tv-card-root], button, a').filter({
    hasText: /News 24|Mock|channel/i,
  });
  const first = page.getByRole("button", { name: /News 24/i }).first();
  if (await first.isVisible().catch(() => false)) {
    await first.click();
  } else {
    const anyCard = page.locator('[class*="channel"], [data-tv-card-root]').first();
    await anyCard.click({ timeout: 15000 }).catch(() => {});
  }
  await page
    .getByRole("heading", { name: /subscription expired/i })
    .waitFor({ timeout: 20000 });
}

async function fetchExpiredAccount(page) {
  const qs = new URLSearchParams();
  const res = await page.context().request.get(`${BASE}/api/xtream?${qs}`, {
    headers: {
      "x-iptv-server": EXPIRED_CREDS.server,
      "x-iptv-username": EXPIRED_CREDS.username,
      "x-iptv-password": EXPIRED_CREDS.password,
    },
  });
  return res.json();
}

function readPartnerOfferSource() {
  return fs.readFileSync(partnerOfferPath, "utf8");
}

function writePartnerOfferExample() {
  const src = readPartnerOfferSource();
  const next = src.replace(
    /text: \"\",/,
    'text: "Example partner copy for screenshots only.",'
  ).replace(
    /buttonLabel: \"\",/,
    'buttonLabel: "Open example",'
  ).replace(
    /url: \"\",/,
    'url: "https://example.com/partner-signup",'
  );
  fs.writeFileSync(partnerOfferPath, next);
}

function restorePartnerOfferEmpty(original) {
  fs.writeFileSync(partnerOfferPath, original);
}

async function main() {
  fs.mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();
  const expiredAccount = await (async () => {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const account = await fetchExpiredAccount(page);
    await ctx.close();
    return account;
  })();

  const partnerOriginal = readPartnerOfferSource();

  const desktop = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  let page = await desktop.newPage();
  await openExpiredOverlay(page, expiredAccount);
  await page.screenshot({
    path: path.join(OUT, "expired-subscription-desktop-empty-partner.png"),
    fullPage: false,
  });

  const mobile = await browser.newContext({
    ...devices["iPhone 13"],
  });
  page = await mobile.newPage();
  await openExpiredOverlay(page, expiredAccount);
  await page.screenshot({
    path: path.join(OUT, "expired-subscription-mobile-empty-partner.png"),
  });

  const tv = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: SAMSUNG_UA,
  });
  page = await tv.newPage();
  await openExpiredOverlay(page, expiredAccount);
  await page.screenshot({
    path: path.join(OUT, "expired-subscription-tv-empty-partner.png"),
  });

  writePartnerOfferExample();
  await delay(3000);

  page = await desktop.newPage();
  await openExpiredOverlay(page, expiredAccount);
  await page.screenshot({
    path: path.join(OUT, "expired-subscription-desktop-partner-example.png"),
  });

  restorePartnerOfferEmpty(partnerOriginal);

  page = await desktop.newPage();
  await openExpiredOverlay(page, expiredAccount);
  await page.goto(`${BASE}/app/live`, { waitUntil: "networkidle" });
  await delay(1000);
  const activePage = await browser.newContext({
    viewport: { width: 1280, height: 800 },
  });
  const activeCtx = activePage;
  const activeP = await activeCtx.newPage();
  const activeCreds = {
    server: `${BASE}/api/review-panel`,
    username: "samsung_review",
    password: REVIEW_PASSWORD,
  };
  await activeCtx.request.post(`${BASE}/api/iptv/session`, {
    data: { creds: activeCreds },
  });
  const activeAccount = await (async () => {
    const res = await activeCtx.request.get(`${BASE}/api/xtream?`, {
      headers: {
        "x-iptv-server": activeCreds.server,
        "x-iptv-username": activeCreds.username,
        "x-iptv-password": activeCreds.password,
      },
    });
    return res.json();
  })();
  await activeP.addInitScript(
    ({ key, value }) => localStorage.setItem(key, value),
    {
      key: "iptv-auth",
      value: JSON.stringify({
        state: { creds: activeCreds, account: activeAccount },
        version: 1,
      }),
    }
  );
  await activeP.goto(`${BASE}/app/live`, { waitUntil: "networkidle" });
  await delay(1500);
  await activeP.getByRole("button", { name: /News 24/i }).first().click();
  await delay(4000);
  await activeP.screenshot({
    path: path.join(OUT, "expired-subscription-healthy-channel-playing.png"),
  });

  await browser.close();
  console.log("Screenshots written to", OUT);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});