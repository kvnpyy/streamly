import { execSync } from "node:child_process";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

describe("product useEffect budget", () => {
  it("keeps useEffect count at 226 across src", () => {
    const count = Number(
      execSync(
        `rg -o 'useEffect\\(' src --glob '*.{ts,tsx}' | wc -l`,
        { cwd: root, encoding: "utf8" }
      ).trim()
    );
    expect(count).toBe(226);
  });
});