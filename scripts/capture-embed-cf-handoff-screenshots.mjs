/**
 * Screenshots for embed challenged new-tab panel (desktop, mobile, TV).
 * Requires: Next server on CAPTURE_ORIGIN (embed-cf-handoff-demo.html in build).
 */
import { chromium, devices } from "playwright";
import fs from "node:fs";
import path from "node:path";

const origin = process.env.CAPTURE_ORIGIN ?? "http://127.0.0.1:3000";
const outDir = process.env.CAPTURE_OUT ?? "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

const demo = `${origin}/embed-cf-handoff-demo.html`;

const browser = await chromium.launch({ headless: true });

async function shot(page, url, file) {
  await page.goto(url, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: "Play in new tab" }).waitFor();
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(outDir, file) });
}

const desktop = await browser.newPage({ viewport: { width: 1280, height: 820 } });
await shot(desktop, demo, "embed-cf-handoff-desktop.png");

const mobile = await browser.newPage({ ...devices["iPhone 13"] });
await shot(mobile, demo, "embed-cf-handoff-mobile.png");

const tv = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
await shot(tv, `${demo}?tv=1`, "embed-cf-handoff-tv.png");

await browser.close();
console.log(
  JSON.stringify({
    saved: [
      "embed-cf-handoff-desktop.png",
      "embed-cf-handoff-mobile.png",
      "embed-cf-handoff-tv.png",
    ].map((f) => path.join(outDir, f)),
  })
);