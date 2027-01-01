import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.join(
  process.cwd(),
  "scripts/home-sources-first-paint-dom.mjs"
);
const hasBaseUrl = Boolean(process.env.P0_TEST_BASE_URL?.trim());

describe("home Sources first paint (playwright)", () => {
  it.skipIf(!hasBaseUrl)(
    "mobile 390 and desktop 1440 never flash Your library (needs P0_TEST_BASE_URL)",
    { timeout: 120_000 },
    () => {
      const r = spawnSync(process.execPath, [script], {
        cwd: process.cwd(),
        encoding: "utf8",
        env: {
          ...process.env,
          SKIP_ROUND2_BUILD: "1",
        },
        timeout: 110_000,
      });
      if (r.status !== 0) {
        process.stderr.write(r.stderr ?? "");
        process.stdout.write(r.stdout ?? "");
      }
      expect(r.status).toBe(0);
    }
  );
});