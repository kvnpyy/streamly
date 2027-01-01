#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const MAX_CLS = Number(process.env.ROUND2_MAX_CLS ?? "0.1");

async function measureCls(page, path) {
  await page.goto(`${BASE}${path}`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(500);
  const cls = await page.evaluate(async () => {
    let value = 0;
    const observer = new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        if (entry.hadRecentInput) continue;
        value += entry.value;
      }
    });
    observer.observe({ type: "layout-shift", buffered: true });
    await new Promise((r) => setTimeout(r, 4500));
    observer.disconnect();
    return value;
  });
  return cls;
}

async function main() {
  const browser = await chromium.launch();
  for (const vp of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({
      viewport: { width: vp.width, height: vp.height },
    });
    await seedRound2Browser(page);
    await applyRound2Mocks(page);
    const cls = await measureCls(page, "/app/movies");
    await page.close();
    if (cls > MAX_CLS) {
      console.error(`CLS ${cls.toFixed(3)} on ${vp.name} exceeds ${MAX_CLS}`);
      process.exit(1);
    }
    console.log(`round2-cls OK ${vp.name}=${cls.toFixed(3)}`);
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});