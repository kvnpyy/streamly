import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const episodeList = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../components/sources/CatalogSourcesEpisodeList.tsx"
);

describe("catalog episode air date formatting (round2 shift-left)", () => {
  it("formats episode dates before rendering", () => {
    const src = readFileSync(episodeList, "utf8");
    expect(src).toContain("formatCatalogEpisodeAirDate");
  });
});