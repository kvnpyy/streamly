import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.join(process.cwd(), "scripts/series-detail-mobile-scroll.mjs");
const hasBaseUrl = Boolean(process.env.P0_TEST_BASE_URL?.trim());

describe("series detail mobile scroll (playwright)", () => {
  it.skipIf(!hasBaseUrl)(
    "opens IPTV and catalog series at scroll top on 390×844 iPhone (needs P0_TEST_BASE_URL)",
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