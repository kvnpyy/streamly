#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function assertProviderPage(page, path, label, { expectLivePrompt = false } = {}) {
  const response = await page.goto(`${BASE}${path}`, {
    waitUntil: "load",
    timeout: 60_000,
  });
  const status = response?.status() ?? 0;
  if (status >= 500) {
    console.error(`round2-sources-provider-pages ${label} HTTP ${status}`);
    process.exit(1);
  }
  await page.waitForTimeout(5500);
  const crashed =
    (await page.getByText("Something went wrong").count()) > 0;
  if (crashed) {
    console.error(`round2-sources-provider-pages ${label} error boundary`);
    process.exit(1);
  }
  const deviceSignIn = await page.getByText("Not signed in on this device").count();
  if (deviceSignIn > 0) {
    console.error(`round2-sources-provider-pages ${label} showed guest sign-in (catalog-only bug)`);
    process.exit(1);
  }
  if (path === "/app") {
    const homeVisible =
      (await page.getByText("Trending Movies").count()) > 0 ||
      (await page.getByText("Trending Shows").count()) > 0 ||
      (await page.locator('[data-home-section="trending-movies"]').count()) > 0;
    if (!homeVisible) {
      console.error(`round2-sources-provider-pages ${label} missing catalog home content`);
      process.exit(1);
    }
  }
  if (path === "/app/movies") {
    const moviesVisible =
      (await page.getByText("Trending this week").count()) > 0 ||
      (await page.getByRole("heading", { name: "Movies" }).count()) > 0;
    if (!moviesVisible) {
      console.error(`round2-sources-provider-pages ${label} missing catalog movies browse`);
      process.exit(1);
    }
  }
  if (path.startsWith("/app/search")) {
    const crashed =
      (await page.getByText("Something went wrong").count()) > 0;
    if (crashed) {
      console.error(`round2-sources-provider-pages ${label} search error boundary`);
      process.exit(1);
    }
    const hasCatalogSection =
      (await page.getByText(/^Movies \(/).count()) > 0 ||
      (await page.getByText("IPTV provider").count()) > 0;
    if (!hasCatalogSection) {
      console.error(`round2-sources-provider-pages ${label} search missing catalog UI`);
      process.exit(1);
    }
  }
  if (expectLivePrompt) {
    const prompt = await page.getByRole("button", { name: "Add your provider" }).count();
    if (prompt < 1) {
      console.error(`round2-sources-provider-pages ${label} missing add-provider prompt`);
      process.exit(1);
    }
  }
  const onboardingOnly =
    (await page.getByRole("heading", { name: /connect/i }).count()) > 0 &&
    (await page.getByText("Trending Movies").count()) === 0;
  if (onboardingOnly) {
    console.error(`round2-sources-provider-pages ${label} stuck on provider onboarding`);
    process.exit(1);
  }
  console.log(`round2-sources-provider-pages OK ${label}`);
}

async function main() {
  const viewports = [
    { name: "desktop", width: 1440, height: 900, tv: false },
    { name: "mobile", width: 390, height: 844, tv: false },
    { name: "tv", width: 1920, height: 1080, tv: true },
  ];
  const paths = [
    { path: "/app", key: "home" },
    { path: "/app/movies", key: "movies" },
    { path: "/app/search?q=audit", key: "search" },
    { path: "/app/live", key: "live", expectLivePrompt: true },
  ];

  const browser = await chromium.launch();
  for (const vp of viewports) {
    const context = await browser.newContext({
      viewport: { width: vp.width, height: vp.height },
      ...(vp.tv
        ? { userAgent: "Mozilla/5.0 (SMART-TV) StreamlyAudit/1.0" }
        : {}),
    });
    const page = await context.newPage();
    await seedRound2Browser(page, { tv: vp.tv, noProvider: true });
    await applyRound2Mocks(page, { noProvider: true });
    for (const { path, key, expectLivePrompt } of paths) {
      await assertProviderPage(page, path, `${vp.name}-${key}`, {
        expectLivePrompt: Boolean(expectLivePrompt),
      });
    }
    await context.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});