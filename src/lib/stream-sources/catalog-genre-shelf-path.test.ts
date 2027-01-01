import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { genreShelfCatalogSlug } from "@/lib/stream-sources/genre-shelf-catalog";

const here = path.dirname(fileURLToPath(import.meta.url));

describe("catalog genre shelf path (round2 shift-left)", () => {
  it("uses Cinemeta top/genre= slug so genre rows differ", () => {
    expect(genreShelfCatalogSlug("Action")).toBe("top/genre=Action");
    const browse = readFileSync(path.join(here, "catalog-browse.ts"), "utf8");
    expect(browse).toContain("genreShelfCatalogSlug(genre)");
  });
});