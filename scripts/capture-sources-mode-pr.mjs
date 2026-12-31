import { chromium } from "playwright";
import fs from "node:fs";

const origin = process.env.CAPTURE_ORIGIN ?? "http://127.0.0.1:3000";
const outDir = process.env.CAPTURE_OUT ?? "/opt/cursor/artifacts";
fs.mkdirSync(outDir, { recursive: true });

async function seedDemoCreds(page) {
  await page.evaluate(() => {
    localStorage.setItem(
      "iptv-auth",
      JSON.stringify({
        state: {
          creds: {
            server: "https://panel.example.com",
            username: "demo",
            password: "demo",
          },
          account: null,
        },
        version: 1,
      })
    );
  });
}

async function loginStreamAccount(page, email) {
  await page.goto(`${origin}/login`);
  const streamForm = page
    .locator("form")
    .filter({ has: page.getByRole("button", { name: "Sign in", exact: true }) })
    .last();
  await streamForm.getByLabel("Email").fill(email);
  await streamForm.getByLabel("Password", { exact: true }).fill("TestPass123!");
  await streamForm.getByRole("button", { name: "Sign in", exact: true }).click();
  for (let i = 0; i < 40; i++) {
    const hasUser = await page.evaluate(async () => {
      const r = await fetch("/api/auth/session", { cache: "no-store" });
      const s = await r.json();
      return Boolean(s?.user?.email);
    });
    if (hasUser) return;
    await page.waitForTimeout(500);
  }
  throw new Error("sign-in failed");
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

await loginStreamAccount(page, "demo-admin@streamly.test");
await seedDemoCreds(page);
await page.goto(`${origin}/app/admin`);
await page.getByRole("button", { name: "Sources" }).waitFor({ timeout: 60_000 });
await page.screenshot({
  path: `${outDir}/admin-sources-fallback-toggle.png`,
});
await page.goto(`${origin}/app/movies`);
await page.waitForTimeout(2000);
await page.screenshot({ path: `${outDir}/sources-mode-movies-browse.png` });
await page.goto(`${origin}/app/series`);
await page.waitForTimeout(2000);
await page.screenshot({ path: `${outDir}/sources-mode-tv-browse.png` });
await page.goto(`${origin}/app/movies/tt0111161`);
await page.waitForTimeout(2000);
await page.screenshot({ path: `${outDir}/play-from-source-picker.png` });

await browser.close();
console.log("saved to", outDir);