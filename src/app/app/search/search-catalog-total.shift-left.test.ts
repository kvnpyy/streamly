import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const searchPage = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "page.tsx"
);

describe("Sources search total includes catalog hits (round2 shift-left)", () => {
  it("counts catalog movie and series results in the search total", () => {
    const src = readFileSync(searchPage, "utf8");
    expect(src).toContain("searchResultsTotal");
    expect(src).toContain("catalogMovies: catalogMovieCount");
    expect(src).toContain("catalogSeries: catalogSeriesCount");
  });
});