import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.join(process.cwd(), "scripts/e2e-embed-challenged-browser.mjs");

function runBrowserE2e(browser: "chromium" | "webkit") {
  const result = spawnSync(process.execPath, [script], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      PLAYWRIGHT_BROWSER: browser,
      SKIP_E2E_BUILD: process.env.SKIP_E2E_BUILD ?? "1",
      OUT_DIR:
        process.env.EMBED_CHALLENGE_OUT_DIR ??
        path.join(process.cwd(), ".tmp", `embed-challenged-shift-left-${browser}`),
    },
    encoding: "utf8",
    timeout: 240_000,
  });
  if (result.status !== 0) {
    const msg = [result.stdout, result.stderr].filter(Boolean).join("\n");
    throw new Error(
      msg.includes("Host system is missing dependencies")
        ? `${browser} e2e requires Playwright browser deps.\n${msg}`
        : msg || `${browser} e2e exited ${result.status}`
    );
  }
  expect(result.status).toBe(0);
}

describe.sequential("embed challenged browser e2e (shift-left)", () => {
  it(
    "chromium: handoff panel, localStorage, second play skips proxy, TV focus ring",
    () => runBrowserE2e("chromium"),
    300_000
  );
  it(
    "webkit: handoff panel, localStorage, second play skips proxy, TV focus ring",
    () => runBrowserE2e("webkit"),
    300_000
  );
});