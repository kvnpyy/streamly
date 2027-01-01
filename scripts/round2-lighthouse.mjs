#!/usr/bin/env node
/**
 * Lightweight perf snapshot (Playwright performance APIs — no lighthouse npm dep).
 * Writes docs/ui-audit-screenshots/lighthouse.md only.
 */
import { writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const outMd = path.join(root, "docs/ui-audit-screenshots/lighthouse.md");

async function measure(page, url) {
  await page.goto(url, { waitUntil: "load", timeout: 90_000 });
  await page.waitForTimeout(2800);
  return page.evaluate(async () => {
    let cls = 0;
    const clsObs = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (!e.hadRecentInput) cls += e.value;
      }
    });
    clsObs.observe({ type: "layout-shift", buffered: true });
    let lcp = 0;
    const lcpObs = new PerformanceObserver((list) => {
      const entries = list.getEntries();
      const last = entries[entries.length - 1];
      if (last) lcp = last.startTime;
    });
    lcpObs.observe({ type: "largest-contentful-paint", buffered: true });
    await new Promise((r) => setTimeout(r, 1200));
    clsObs.disconnect();
    lcpObs.disconnect();
    const nav = performance.getEntriesByType("navigation")[0];
    const fcp =
      performance.getEntriesByName("first-contentful-paint")[0]?.startTime ?? 0;
    return {
      lcpMs: lcp || null,
      cls,
      fcpMs: fcp,
      domContentLoadedMs: nav?.domContentLoadedEventEnd ?? 0,
    };
  });
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext();
  await applyRound2Mocks(context);
  const page = await context.newPage();
  await seedRound2Browser(page);

  const rows = [];
  for (const preset of [
    { name: "desktop", width: 1440, height: 900 },
    { name: "mobile", width: 390, height: 844 },
  ]) {
    await page.setViewportSize({ width: preset.width, height: preset.height });
    for (const p of [
      { id: "home-sources", path: "/app" },
      { id: "movies-sources", path: "/app/movies" },
    ]) {
      const m = await measure(page, `${BASE}${p.path}`);
      rows.push({ page: p.id, preset: preset.name, ...m });
      console.log(
        `${p.id} ${preset.name}: LCP=${((m.lcpMs ?? 0) / 1000).toFixed(2)}s CLS=${m.cls.toFixed(3)}`
      );
    }
  }

  const lines = [
    "# Round2 perf snapshot (mocked Sources)",
    "",
    `Captured: ${new Date().toISOString()}`,
    `Base: ${BASE}`,
    "",
    "| Page | Viewport | LCP | CLS | FCP |",
    "|------|----------|-----|-----|-----|",
    ...rows.map((r) => {
      const lcp = r.lcpMs != null ? `${(r.lcpMs / 1000).toFixed(2)}s` : "—";
      const fcp = r.fcpMs ? `${(r.fcpMs / 1000).toFixed(2)}s` : "—";
      return `| ${r.page} | ${r.preset} | ${lcp} | ${r.cls.toFixed(3)} | ${fcp} |`;
    }),
    "",
    "_Note: real TMDB/Cinemeta traffic can differ; use for regression only._",
    "",
  ];
  writeFileSync(outMd, lines.join("\n"));
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});