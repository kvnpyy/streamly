import { chromium } from "playwright";
import fs from "node:fs";

const origin = process.env.CAPTURE_ORIGIN ?? "http://127.0.0.1:3000";
const outDir = process.env.CAPTURE_OUT ?? "/opt/cursor/artifacts";
const testPage = `${origin}/embed-player-test.html`;
fs.mkdirSync(outDir, { recursive: true });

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
    const ok = await page.evaluate(async () => {
      const r = await fetch("/api/auth/session", { cache: "no-store" });
      const s = await r.json();
      return Boolean(s?.user?.email);
    });
    if (ok) return;
    await page.waitForTimeout(500);
  }
  throw new Error("sign-in failed");
}

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });

await loginStreamAccount(page, "demo-admin@streamly.test");

const sessionUser = await page.evaluate(async () => {
  const r = await fetch("/api/auth/session", { cache: "no-store" });
  const s = await r.json();
  return { id: s?.user?.id, email: s?.user?.email };
});

await page.evaluate(async (embedTemplates) => {
  await fetch("/api/admin/stream-sources", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      sources: [
        {
          id: "cap-embed-1",
          name: "Local embed test",
          enabled: true,
          baseUrl: "",
          protocol: "embed_player",
          embedMovieUrlTemplate: embedTemplates.movie,
          embedTvUrlTemplate: embedTemplates.tv,
          sortOrder: 0,
        },
      ],
    }),
  });
  await fetch("/api/admin/stream-sources/grants", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sourceId: "cap-embed-1", email: "demo-admin@streamly.test" }),
  });
  const me = await fetch("/api/auth/session", { cache: "no-store" }).then((r) =>
    r.json()
  );
  await fetch("/api/admin/stream-sources/user-mode", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ userId: me?.user?.id, enabled: true }),
  });
}, { movie: testPage, tv: `${testPage}?s={season}&e={episode}` });

if (!sessionUser?.id) {
  throw new Error("no session user for capture");
}

await page.goto(`${origin}/app/movies/tt0111161`);
await page.getByRole("button", { name: /play/i }).first().click();
await page.getByRole("button", { name: "Back" }).waitFor({ timeout: 60_000 });
await page.getByText("Embed player test page").waitFor({ timeout: 60_000 });
await page.waitForTimeout(800);
await page.screenshot({
  path: `${outDir}/embed-player-local-test.png`,
  fullPage: false,
});

await browser.close();
console.log("saved", `${outDir}/embed-player-local-test.png`);