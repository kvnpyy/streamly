import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("tv catalog spatial row index (round2 shift-left)", () => {
  it("indexes shelf rows within the navigation root, not each wrapper parent", () => {
    const file = path.join(
      process.cwd(),
      "src/lib/tv-catalog-spatial-keydown.ts"
    );
    const src = fs.readFileSync(file, "utf8");
    expect(src).toMatch(/function rowIndex\(el: HTMLElement, root: HTMLElement\)/);
    expect(src).toMatch(/root\.querySelectorAll\("\[data-tv-shelf-row\]"\)/);
    expect(src).not.toMatch(/row\.parentElement\.querySelectorAll/);
  });
});