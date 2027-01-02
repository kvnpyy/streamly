/**
 * Screenshots for embed CF handoff demo (desktop, mobile, TV, stall sheet).
 * Requires: Next/static server on CAPTURE_ORIGIN, local embed repro on EMBED_HTTP_PORT.
 */
import { chromium, devices } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const origin = process.env.CAPTURE_ORIGIN ?? "http://127.0.0.1:3000";
const httpPort = Number(process.env.EMBED_HTTP_PORT || 18080);
const outDir = process.env.CAPTURE_OUT ?? "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

const repro = spawn(process.execPath, [path.join(__dirname, "local-embed-repro-server.mjs")], {
  env: { ...process.env, EMBED_HTTP_PORT: String(httpPort) },
  stdio: ["ignore", "pipe", "pipe"],
});

await new Promise((resolve, reject) => {
  repro.stdout?.on("data", (c) => {
    const text = String(c);
    if (text.includes("127.0.0.1") && text.includes("http")) resolve();
  });
  repro.stderr?.on("data", (c) => console.error(String(c)));
  repro.on("error", reject);
  setTimeout(() => reject(new Error("embed repro server timeout")), 15_000);
});

const base = `${origin}/embed-cf-handoff-demo.html?embedPort=${httpPort}`;

const browser = await chromium.launch({ headless: true });

async function shot(page, url, file, viewport) {
  await page.setViewportSize(viewport);
  await page.goto(url, { waitUntil: "domcontentloaded" });
  if (!url.includes("mode=stall")) {
    const frame = page.frameLocator("iframe");
    await Promise.race([
      frame.getByText("LOCAL EMBED PLAYER").waitFor({ timeout: 90_000 }),
      frame.getByText("Checking your browser").waitFor({ timeout: 90_000 }),
    ]);
    await page.waitForTimeout(1200);
    try {
      await frame.getByText("LOCAL EMBED PLAYER").waitFor({ timeout: 15_000 });
    } catch {
      /* challenge page is still valid evidence */
    }
  } else {
    await page.getByRole("button", { name: "Open in new tab" }).waitFor();
  }
  await page.screenshot({ path: path.join(outDir, file) });
}

const desktop = await browser.newPage();
await shot(desktop, base, "embed-cf-handoff-desktop.png", { width: 1280, height: 820 });

const mobile = await browser.newPage({ ...devices["iPhone 13"] });
await shot(mobile, base, "embed-cf-handoff-mobile.png", mobile.viewportSize() ?? { width: 390, height: 844 });

const tv = await browser.newPage();
await shot(tv, base, "embed-cf-handoff-tv.png", { width: 1920, height: 1080 });

const stall = await browser.newPage({ ...devices["iPhone 13"] });
await shot(
  stall,
  `${base}&mode=stall`,
  "embed-cf-handoff-stall-sheet.png",
  stall.viewportSize() ?? { width: 390, height: 844 }
);

await browser.close();
repro.kill();
console.log(
  JSON.stringify({
    saved: [
      "embed-cf-handoff-desktop.png",
      "embed-cf-handoff-mobile.png",
      "embed-cf-handoff-tv.png",
      "embed-cf-handoff-stall-sheet.png",
    ].map((f) => path.join(outDir, f)),
  })
);