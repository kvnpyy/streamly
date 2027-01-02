import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const globalsCss = readFileSync(
  path.join(process.cwd(), "src/app/globals.css"),
  "utf8"
);

describe("Web settings desktop nav (shift-left)", () => {
  it("hides the mobile-only All settings bar at >=1024px in globals.css", () => {
    expect(globalsCss).toContain(".settings-detail__mobile-bar");
    expect(globalsCss).toMatch(
      /@media \(min-width: 1024px\)[\s\S]*\.settings-detail__mobile-bar[\s\S]*display:\s*none/
    );
  });
});