#!/usr/bin/env node
import { chromium } from "playwright";
import {
  applyRound2Mocks,
  applyRound2SessionCookie,
  seedRound2Browser,
} from "./round2-mock-routes.mjs";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const SAMPLE_MS = 30;
const SAMPLE_UNTIL_MS = 1_500;

async function frameState(page) {
  return page.evaluate(() => {
    const main = document.querySelector("[data-app-main-content]");
    const text = (main?.textContent ?? document.body.textContent ?? "").trim();
    const hasLibrary = text.includes("Your library");
    const hasSources =
      Boolean(document.querySelector('[data-home-section="trending-movies"]')) ||
      Boolean(document.querySelector("[data-sources-home-server-preview]"));
    const hasIptvHome =
      text.includes("Your library") ||
      (text.includes("Welcome back") && text.includes("Jump into Live TV"));
    const shellSpinner = Boolean(
      document.querySelector(".min-h-screen.grid.place-items-center .animate-spin")
    );
    const poweredOnly =
      /Powered by Streamly/i.test(text) &&
      !hasLibrary &&
      !hasSources &&
      !shellSpinner &&
      text.replace(/\s+/g, " ").length < 80;
    const blankMain =
      !hasLibrary &&
      !hasSources &&
      !shellSpinner &&
      (poweredOnly || text.replace(/\s+/g, " ").length < 25);
    return { hasLibrary, hasSources, hasIptvHome, shellSpinner, blankMain, poweredOnly };
  });
}

async function sampleAfterGoto(page) {
  await page.goto(`${BASE}/app`, { waitUntil: "commit" });
  const frames = [];
  const start = Date.now();
  while (Date.now() - start < SAMPLE_UNTIL_MS) {
    frames.push({ t: Date.now() - start, ...(await frameState(page)) });
    await page.waitForTimeout(SAMPLE_MS);
  }
  return frames;
}

async function runMode(browser, viewport, ua, mode, label) {
  const context = await browser.newContext({ viewport, userAgent: ua });
  const page = await context.newPage();
  await applyRound2SessionCookie(context, BASE);
  await applyRound2Mocks(context, { sourcesMode: mode === "sources" });
  await seedRound2Browser(page);
  const frames = await sampleAfterGoto(page);
  for (const f of frames) {
    if (f.blankMain || f.poweredOnly) {
      console.error(`${label} FAIL blank @${f.t}ms`, f);
      process.exit(1);
    }
    if (mode === "sources" && f.hasLibrary) {
      console.error(`${label} FAIL library flash @${f.t}ms`, f);
      process.exit(1);
    }
  }
  if (mode === "sources") {
    const sawSources = frames.some((f) => f.hasSources || f.shellSpinner);
    if (!sawSources) {
      console.error(`${label} FAIL never showed sources or spinner`, frames.slice(0, 5));
      process.exit(1);
    }
  }
  if (mode === "iptv") {
    const sawIptv = frames.some((f) => f.hasIptvHome || f.shellSpinner);
    if (!sawIptv) {
      console.error(`${label} FAIL never showed IPTV shell`, frames.slice(0, 5));
      process.exit(1);
    }
  }
  console.log(`${label} OK (${frames.length} frames)`);
  await context.close();
}

async function main() {
  const browser = await chromium.launch();
  const sizes = [
    { w: 390, h: 844, ua: IPHONE_UA, tag: "mobile-390" },
    { w: 1440, h: 900, ua: DESKTOP_UA, tag: "desktop-1440" },
  ];
  for (const { w, h, ua, tag } of sizes) {
    await runMode(browser, { width: w, height: h }, ua, "sources", `sources-${tag}`);
    await runMode(browser, { width: w, height: h }, ua, "iptv", `iptv-${tag}`);
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});