#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function assertProviderPage(page, path, label) {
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
    await seedRound2Browser(page, { tv: vp.tv });
    await applyRound2Mocks(page);
    for (const { path, key } of paths) {
      await assertProviderPage(page, path, `${vp.name}-${key}`);
    }
    await context.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});