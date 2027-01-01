import { describe, expect, it } from "vitest";
import { genreShelfCatalogSlug } from "@/lib/stream-sources/genre-shelf-catalog";

describe("genreShelfCatalogSlug", () => {
  it("uses Cinemeta top/genre path so shelves differ by genre", () => {
    expect(genreShelfCatalogSlug("Action")).toBe("top/genre=Action");
    expect(genreShelfCatalogSlug("Comedy")).toBe("top/genre=Comedy");
    expect(genreShelfCatalogSlug("Action")).not.toBe(
      genreShelfCatalogSlug("Comedy")
    );
  });
});