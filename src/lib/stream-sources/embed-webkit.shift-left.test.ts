import { spawnSync } from "node:child_process";
import path from "node:path";
import { webkit } from "playwright";
import { beforeAll, describe, expect, it } from "vitest";

const script = path.join(process.cwd(), "scripts/e2e-embed-webkit-proxy.mjs");

let webkitAvailable = false;

beforeAll(async () => {
  try {
    const browser = await webkit.launch({ headless: true });
    await browser.close();
    webkitAvailable = true;
  } catch {
    webkitAvailable = false;
  }
});

describe("webkit iphone embed proxy e2e", () => {
  it(
    "proxied gated embed progresses and sandbox blocks popups",
    async (ctx) => {
      if (!webkitAvailable) {
        ctx.skip();
        return;
      }
      const result = spawnSync(process.execPath, [script], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          SKIP_E2E_BUILD: process.env.SKIP_E2E_BUILD ?? "1",
          E2E_PORT: process.env.E2E_WEBKIT_PORT ?? "3043",
        },
        encoding: "utf8",
        timeout: 180_000,
      });
      if (result.status !== 0) {
        // eslint-disable-next-line no-console -- test failure diagnostics
        console.error(result.stdout, result.stderr);
      }
      expect(result.status).toBe(0);
    },
    180_000
  );
});