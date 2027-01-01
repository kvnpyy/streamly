#!/usr/bin/env node
import { chromium } from "playwright";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir =
  process.env.SCREENSHOT_OUT_DIR ?? "/opt/cursor/artifacts/streamly-granted-no-provider";
mkdirSync(outDir, { recursive: true });

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

const captures = [
  { name: "home", path: "/app" },
  { name: "movies", path: "/app/movies" },
  { name: "live", path: "/app/live" },
];

const viewports = [
  { tag: "desktop", width: 1440, height: 900, tv: false },
  { tag: "mobile", width: 390, height: 844, tv: false },
  { tag: "tv", width: 1920, height: 1080, tv: true },
];

async function main() {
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
    for (const shot of captures) {
      await page.goto(`${BASE}${shot.path}`, { waitUntil: "load", timeout: 60_000 });
      await page.waitForTimeout(4500);
      const file = path.join(outDir, `${vp.tag}-${shot.name}.png`);
      await page.screenshot({ path: file, fullPage: shot.name !== "live" });
      console.log(file);
    }
    await context.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});