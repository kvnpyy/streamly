#!/usr/bin/env node
/**
 * Settings UI before/after screenshots (desktop 1440, mobile 390, TV 1920).
 * Before: /store-demo/settings-legacy
 * After:  /store-demo/settings (web) and /store-demo/tv-settings (TV)
 *
 * Usage: npm run build && node scripts/capture-settings-revamp-screenshots.mjs
 */
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT_DIR = process.env.SCREENSHOT_OUT_DIR ?? "/opt/cursor/artifacts";
const PORT = Number(process.env.UI_AUDIT_PORT ?? 3022);
const BASE = process.env.P0_TEST_BASE_URL ?? `http://127.0.0.1:${PORT}`;

const SAMSUNG_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/76.0.3809.132 TV Safari/537.36";

async function waitForOrigin(url, attempts = 80) {
  for (let i = 0; i < attempts; i++) {
    try {
      const r = await fetch(url, { redirect: "manual" });
      if (r.status > 0 && r.status < 600) return;
    } catch {
      /* retry */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`Timed out waiting for ${url}`);
}

async function main() {
  await fs.mkdir(OUT_DIR, { recursive: true });

  let server;
  if (!process.env.P0_TEST_BASE_URL) {
    server = spawn("npm", ["run", "start"], {
      cwd: ROOT,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, PORT: String(PORT) },
    });
    server.stdout?.on("data", (c) => process.stdout.write(c));
    server.stderr?.on("data", (c) => process.stderr.write(c));
    await waitForOrigin(BASE);
  }

  const browser = await chromium.launch({ headless: true });
  try {
    const legacyShots = [
      {
        file: "settings-before-desktop-1440.png",
        viewport: { width: 1440, height: 900 },
        path: "/store-demo/settings-legacy",
      },
      {
        file: "settings-before-mobile-390.png",
        viewport: { width: 390, height: 844 },
        path: "/store-demo/settings-legacy",
      },
      {
        file: "settings-before-tv-1920.png",
        viewport: { width: 1920, height: 1080 },
        path: "/store-demo/tv-settings",
        userAgent: SAMSUNG_UA,
      },
    ];

    const afterShots = [
      {
        file: "settings-after-desktop-1440.png",
        viewport: { width: 1440, height: 900 },
        path: "/store-demo/settings?section=playlists",
      },
      {
        file: "settings-after-mobile-390.png",
        viewport: { width: 390, height: 844 },
        path: "/store-demo/settings?section=account",
      },
      {
        file: "settings-after-tv-1920.png",
        viewport: { width: 1920, height: 1080 },
        path: "/store-demo/tv-settings",
        userAgent: SAMSUNG_UA,
      },
    ];

    for (const shot of [...legacyShots, ...afterShots]) {
      const ctx = await browser.newContext({
        viewport: shot.viewport,
        userAgent: shot.userAgent,
        deviceScaleFactor: 1,
      });
      const page = await ctx.newPage();
      await page.goto(`${BASE}${shot.path}`, { waitUntil: "domcontentloaded" });
      await page.waitForTimeout(2000);
      const outPath = path.join(OUT_DIR, shot.file);
      await page.screenshot({ path: outPath, fullPage: true });
      console.log(`Wrote ${outPath}`);
      await ctx.close();
    }
  } finally {
    await browser.close();
    if (server) server.kill("SIGTERM");
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});