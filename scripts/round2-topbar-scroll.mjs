#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function assertTitleClear(page, label, scrollPx) {
  const ok = await page.evaluate((px) => {
    const bar = document.querySelector("[data-app-topbar]");
    if (!bar) return { ok: false, reason: "missing-topbar" };
    window.scrollTo(0, px);
    const barRect = bar.getBoundingClientRect();
    const titles = [
      ...document.querySelectorAll(
        '[data-home-section="trending-movies"] h2, [data-tv-shelf-row] h2'
      ),
    ];
    const title = titles.find((t) => {
      const r = t.getBoundingClientRect();
      return r.bottom > barRect.bottom && r.top < window.innerHeight;
    });
    if (!title) return { ok: false, reason: "no-visible-title", scrollY: px };
    const titleRect = title.getBoundingClientRect();
    const gap = titleRect.top - barRect.bottom;
    return {
      ok: gap >= -2,
      gap,
      barBottom: barRect.bottom,
      titleTop: titleRect.top,
      scrollY: window.scrollY,
    };
  }, scrollPx);
  if (!ok.ok) {
    console.error(`topbar scroll check failed (${label}, scroll=${scrollPx}):`, ok);
    process.exit(1);
  }
  console.log(
    `round2-topbar-scroll OK (${label}, scroll=${scrollPx}, gap=${ok.gap?.toFixed(1)}px)`
  );
}

async function main() {
  const browser = await chromium.launch();
  for (const vp of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    const page = await browser.newPage({ viewport: vp });
    await seedRound2Browser(page);
    await applyRound2Mocks(page);
    await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
    await page.waitForSelector("[data-app-topbar]", { timeout: 25_000 });
    await page.waitForTimeout(3500);
    await assertTitleClear(page, vp.name, 0);
    await assertTitleClear(page, `${vp.name}-scrolled`, 360);
    await page.close();
  }
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});