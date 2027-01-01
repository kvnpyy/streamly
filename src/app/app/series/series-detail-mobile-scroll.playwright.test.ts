import { spawnSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const script = path.join(process.cwd(), "scripts/series-detail-mobile-scroll.mjs");

describe("series detail mobile scroll (playwright)", () => {
  it("opens IPTV and catalog series at scroll top on 390×844 iPhone", () => {
    const r = spawnSync(process.execPath, [script], {
      cwd: process.cwd(),
      encoding: "utf8",
      env: {
        ...process.env,
        SKIP_ROUND2_BUILD: process.env.P0_TEST_BASE_URL ? "1" : process.env.SKIP_ROUND2_BUILD,
      },
      timeout: process.env.P0_TEST_BASE_URL ? 120_000 : 600_000,
    });
    if (r.status !== 0) {
      process.stderr.write(r.stderr ?? "");
      process.stdout.write(r.stdout ?? "");
    }
    expect(r.status).toBe(0);
  });
});