import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";

const origin = process.env.CAPTURE_ORIGIN ?? "http://127.0.0.1:3000";
const outDir = process.env.CAPTURE_OUT ?? "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
await page.goto(`${origin}/embed-player-test.html`, { waitUntil: "networkidle" });
await page.evaluate(() => {
  const wrap = document.createElement("div");
  wrap.style.cssText =
    "position:fixed;inset:0;background:#000;display:flex;align-items:center;justify-content:center;padding:1.5rem;box-sizing:border-box";
  const shell = document.createElement("div");
  shell.style.cssText =
    "position:relative;width:min(960px,100%);aspect-ratio:16/9;border:1px solid rgba(255,255,255,.12);border-radius:1rem;overflow:hidden;background:#000";
  const bar = document.createElement("div");
  bar.style.cssText =
    "position:absolute;top:1rem;left:1rem;z-index:2;display:flex;gap:.5rem";
  for (const t of ["Back", "Fullscreen"]) {
    const b = document.createElement("button");
    b.textContent = t;
    b.style.cssText =
      "border:1px solid rgba(255,255,255,.15);background:rgba(0,0,0,.65);color:#fff;border-radius:.75rem;padding:.5rem .75rem;font-size:.85rem";
    bar.appendChild(b);
  }
  const frame = document.createElement("iframe");
  frame.src = window.location.href;
  frame.setAttribute(
    "sandbox",
    "allow-scripts allow-same-origin allow-fullscreen allow-autoplay"
  );
  frame.referrerPolicy = "no-referrer";
  frame.style.cssText = "position:absolute;inset:0;width:100%;height:100%;border:0";
  shell.append(bar, frame);
  wrap.appendChild(shell);
  document.body.replaceChildren(wrap);
});
await page
  .frameLocator("iframe")
  .getByText("Embed player test page")
  .waitFor({ timeout: 30_000 });
await page.waitForTimeout(500);
await page.screenshot({
  path: `${outDir}/embed-player-local-test.png`,
});
await browser.close();
console.log("saved", `${outDir}/embed-player-local-test.png`);