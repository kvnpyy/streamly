import { describe, expect, it } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";

const BASELINE_PATH = path.join(
  process.cwd(),
  "docs/ui-audit-screenshots/route-js-budget-baseline-e40dec8.json"
);

describe("route JS budgets (e40dec8 baseline file)", () => {
  it("documents baseline sizes captured before perf PR", () => {
    expect(existsSync(BASELINE_PATH)).toBe(true);
    const baseline = JSON.parse(readFileSync(BASELINE_PATH, "utf8")) as {
      routes: Record<string, { bytes: number; budget: number }>;
    };
    for (const [route, row] of Object.entries(baseline.routes)) {
      expect(row.bytes).toBeGreaterThan(row.budget);
    }
  });
});