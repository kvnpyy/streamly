#!/usr/bin/env node
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const SAMSUNG_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";
const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(__dirname, "..");

function homeRouteHideRule() {
  const css = readFileSync(path.join(ROOT, "src/app/globals.css"), "utf8");
  const match = css.match(
    /\.home-route\s+\[data-sources-home-client-ready\]\s*~\s*\[data-sources-home-server-preview\]\s*\{[^}]+\}/
  );
  if (!match) throw new Error("Missing sibling hide rule in globals.css");
  if (css.includes(":has(")) throw new Error("globals.css still contains :has()");
  return match[0];
}

async function assertSiblingHideWorks(page) {
  const rule = homeRouteHideRule();
  await page.setContent(
    `<style>${rule}
      body { margin: 0; background: #06070b; color: #eef0f6; }
    </style>
    <div class="home-route">
      <div data-sources-home-client-ready><p>client</p></div>
      <div data-sources-home-server-preview><p>Featured</p></div>
    </div>`
  );
  const hidden = await page
    .locator("[data-sources-home-server-preview]")
    .evaluate((el) => getComputedStyle(el).display === "none");
  if (!hidden) {
    throw new Error("Sibling combinator did not hide server preview");
  }
}

async function visibleFeaturedCount(page) {
  return page.evaluate(() => {
    let count = 0;
    for (const el of document.querySelectorAll("p, h1, h2, span")) {
      const t = el.textContent?.trim() ?? "";
      if (!/^Featured$/i.test(t)) continue;
      const s = getComputedStyle(el);
      const rect = el.getBoundingClientRect();
      if (s.display !== "none" && s.visibility !== "hidden" && rect.width > 0 && rect.height > 0) {
        count += 1;
      }
    }
    return count;
  });
}

async function main() {
  const browser = await chromium.launch();
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: SAMSUNG_UA,
  });
  const page = await context.newPage();
  await assertSiblingHideWorks(page);

  await page.addInitScript(() => {
    const blockHas = (rule) => typeof rule === "string" && rule.includes(":has(");
    const origInsert = CSSStyleSheet.prototype.insertRule;
    CSSStyleSheet.prototype.insertRule = function (rule, index) {
      if (blockHas(rule)) return 0;
      return origInsert.call(this, rule, index);
    };
  });

  await seedRound2Browser(page, { tv: true });
  await applyRound2Mocks(context);
  await page.goto(`${BASE}/app`, { waitUntil: "networkidle" });
  await page.waitForSelector(
    '[data-sources-home-client-ready], [data-home-section="trending-movies"]',
    { timeout: 25_000 }
  );
  await page.waitForTimeout(800);

  const clientReady = (await page.locator("[data-sources-home-client-ready]").count()) > 0;
  if (clientReady) {
    await page.evaluate(() => {
      const route = document.querySelector(".home-route");
      const probe = document.createElement("div");
      probe.setAttribute("data-sources-home-server-preview", "");
      probe.innerHTML =
        '<p style="margin:0;font-size:11px;text-transform:uppercase">Featured</p>';
      route?.appendChild(probe);
    });
    const probeHidden = await page
      .locator("[data-sources-home-server-preview]")
      .last()
      .evaluate((el) => getComputedStyle(el).display === "none");
    if (!probeHidden) {
      throw new Error("Live /app: synthetic server-preview stayed visible");
    }
  }

  const featuredCount = await visibleFeaturedCount(page);
  if (featuredCount !== 1) {
    throw new Error(
      `Expected one visible Featured on settled /app (got ${featuredCount})`
    );
  }
  const pageHeight = await page.evaluate(() => document.documentElement.scrollHeight);
  console.log(
    "home-sources-no-duplicate-featured OK",
    JSON.stringify({ featuredCount, clientReady, pageHeight })
  );
  await browser.close();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});