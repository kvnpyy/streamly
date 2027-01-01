#!/usr/bin/env node
/** Generates PNG poster (2:3) and backdrop (16:9) fixtures in public/audit-fixtures/. */
import { chromium } from "playwright";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, "..", "public", "audit-fixtures");
fs.mkdirSync(outDir, { recursive: true });

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });

async function rasterize(html, clip, file) {
  await page.setContent(html, { waitUntil: "load" });
  await page.screenshot({ path: file, clip, type: "png" });
}

for (let i = 1; i <= 12; i++) {
  const hue = (i * 29) % 360;
  const html = `<!DOCTYPE html><html><body style="margin:0">
<div style="width:342px;height:513px;background:
radial-gradient(circle at 30% 20%, hsl(${hue} 85% 62%) 0%, transparent 45%),
radial-gradient(circle at 80% 70%, hsl(${(hue + 80) % 360} 70% 45%) 0%, transparent 40%),
linear-gradient(165deg, hsl(${hue} 55% 28%) 0%, hsl(${(hue + 40) % 360} 40% 14%) 55%, #120818 100%);
position:relative;overflow:hidden;font-family:system-ui,sans-serif;color:#f5f5f5">
<div style="position:absolute;inset:0;background:repeating-linear-gradient(-12deg,transparent,transparent 18px,rgba(255,255,255,0.03) 18px,rgba(255,255,255,0.03) 36px)"></div>
<div style="position:absolute;bottom:0;left:0;right:0;height:45%;background:linear-gradient(transparent,rgba(0,0,0,0.75))"></div>
<p style="position:absolute;bottom:28px;left:24px;margin:0;font-size:22px;font-weight:700">Audit ${i}</p>
</div></body></html>`;
  await rasterize(
    html,
    { x: 0, y: 0, width: 342, height: 513 },
    path.join(outDir, `poster-${String(i).padStart(2, "0")}.png`)
  );
}

const backdropHtml = `<!DOCTYPE html><html><body style="margin:0">
<div style="width:1920px;height:1080px;background:
radial-gradient(ellipse 90% 70% at 75% 35%, hsl(268 55% 38% / 0.95), transparent 55%),
radial-gradient(ellipse 60% 50% at 15% 80%, hsl(210 60% 32% / 0.85), transparent),
linear-gradient(120deg, #0c1020 0%, #1a1535 40%, #0f0a18 100%);position:relative">
<div style="position:absolute;inset:0;background:repeating-linear-gradient(90deg,rgba(255,255,255,0.02) 0 2px,transparent 2px 80px)"></div>
</div></body></html>`;

await rasterize(
  backdropHtml,
  { x: 0, y: 0, width: 1920, height: 1080 },
  path.join(outDir, "backdrop-hero.png")
);

await browser.close();
console.log("Wrote PNG fixtures to", outDir);