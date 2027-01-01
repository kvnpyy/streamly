import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const files = [
  "src/app/app/movies/[id]/page.tsx",
  "src/app/app/series/[id]/page.tsx",
  "src/components/sources/CatalogImdbMovieDetail.tsx",
  "src/components/sources/CatalogImdbSeriesDetail.tsx",
];

describe("Play from is hidden in Sources mode", () => {
  it("routes every Play from source list through the mode check", () => {
    const missing: string[] = [];
    for (const file of files) {
      const text = fs.readFileSync(path.join(process.cwd(), file), "utf8");
      const menus = text.split("<PlayFromSourceMenu").slice(1);
      for (const menu of menus) {
        const block = menu.slice(0, menu.indexOf("/>"));
        if (!block.includes("playFromPickerSources(")) missing.push(file);
      }
    }
    expect(missing).toEqual([]);
  });
});
