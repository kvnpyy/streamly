import { describe, expect, it } from "vitest";
import { pickCatalogBillboardSlides } from "./catalog-billboard";
import type { MediaShelfItem } from "@/components/MediaShelf";

function item(partial: Partial<MediaShelfItem> & Pick<MediaShelfItem, "id" | "title" | "href">): MediaShelfItem {
  return {
    poster: "",
    ...partial,
  };
}

describe("pickCatalogBillboardSlides", () => {
  it("dedupes by href and preserves pool order", () => {
    const slides = pickCatalogBillboardSlides([
      [
        item({ id: 1, title: "A", href: "/app/movies/1" }),
        item({ id: 2, title: "B", href: "/app/movies/2" }),
      ],
      [item({ id: 1, title: "A dup", href: "/app/movies/1" })],
    ]);
    expect(slides.map((s) => s.title)).toEqual(["A", "B"]);
  });

  it("parses imdb route ids for sources mode", () => {
    const slides = pickCatalogBillboardSlides([
      [item({ id: 0, title: "X", href: "/app/movies/tt1234567" })],
    ]);
    expect(slides[0]?.imdbId).toBe("tt1234567");
  });

  it("wires audit fixture backdrop for local poster art", () => {
    const slides = pickCatalogBillboardSlides([
      [
        item({
          id: 1,
          title: "Audit",
          href: "/app/movies/501",
          poster: "/audit-fixtures/poster-01.png",
        }),
      ],
    ]);
    expect(slides[0]?.backdrop).toBe("/audit-fixtures/backdrop-hero.png");
  });
});