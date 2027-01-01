import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.join(process.cwd(), "scripts/e2e-embed-webkit-proxy.mjs");

describe("webkit iphone embed proxy e2e", () => {
  it(
    "proxied gated embed progresses and sandbox blocks popups",
    () => {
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
        const msg = [result.stdout, result.stderr].filter(Boolean).join("\n");
        throw new Error(
          msg.includes("Host system is missing dependencies")
            ? `WebKit e2e requires Playwright browser deps. Install with: npx playwright install webkit && sudo npx playwright install-deps webkit\n${msg}`
            : msg || `e2e exited ${result.status}`
        );
      }
      expect(result.status).toBe(0);
    },
    180_000
  );
});