#!/usr/bin/env node
import { chromium } from "playwright";
import { applyRound2Mocks, seedRound2Browser } from "./round2-mock-routes.mjs";

const BASE = process.env.P0_TEST_BASE_URL ?? "http://127.0.0.1:3000";

async function main() {
  const warnings = [];
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on("console", (msg) => {
    const text = msg.text();
    if (
      msg.type() === "warning" &&
      /preloaded.*not used|was preloaded using link preload/i.test(text)
    ) {
      warnings.push(text);
    }
  });
  await seedRound2Browser(page);
  await applyRound2Mocks(page);
  await page.goto(`${BASE}/app`, { waitUntil: "load", timeout: 60_000 });
  await page.waitForTimeout(4500);
  await page
    .locator("[data-catalog-billboard-backdrop]")
    .first()
    .waitFor({ timeout: 20_000 });
  await page.waitForTimeout(800);

  const imgSrc = await page
    .locator("[data-catalog-billboard-backdrop]")
    .first()
    .evaluate((img) => (img instanceof HTMLImageElement ? img.currentSrc || img.src : ""));
  const preload = await page.evaluate(() => {
    const link = document.querySelector('link[rel="preload"][as="image"]');
    return {
      href: link?.getAttribute("href") ?? "",
      srcset: link?.getAttribute("imagesrcset") ?? "",
    };
  });

  await browser.close();

  if (warnings.length > 0) {
    console.error("round2-hero-preload unused preload warnings:", warnings);
    process.exit(1);
  }
  if (!imgSrc) {
    console.error("round2-hero-preload missing hero backdrop image", { imgSrc });
    process.exit(1);
  }
  if (preload.href) {
    const srcMatches =
      imgSrc === preload.href ||
      preload.srcset.split(",").some((part) => {
        const url = part.trim().split(/\s+/)[0];
        return url && (imgSrc === url || imgSrc.startsWith(url));
      });
    if (!srcMatches) {
      console.error("round2-hero-preload hero img does not match preload", {
        imgSrc,
        preload,
      });
      process.exit(1);
    }
    console.log("round2-hero-preload OK (matched preload)");
  } else {
    console.log("round2-hero-preload OK (no preload link, no warnings)");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});