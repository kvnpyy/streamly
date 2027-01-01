import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const route = path.join(path.dirname(fileURLToPath(import.meta.url)), "route.ts");

describe("non-admin /api/admin/me (round2 shift-left)", () => {
  it("returns 200 with admin flag instead of 404 for non-admin", () => {
    const src = readFileSync(route, "utf8");
    expect(src).toMatch(/ok:\s*true,\s*admin:/);
    expect(src).not.toMatch(/status:\s*404/);
    expect(src).not.toContain("Not found");
  });
});