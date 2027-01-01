import { describe, expect, it } from "vitest";
import { pickCatalogBillboardSlides } from "@/lib/catalog-billboard";

describe("CatalogBillboardHero data", () => {
  it("builds slides with play handlers from shelves", () => {
    const slides = pickCatalogBillboardSlides([
      [
        {
          id: 1,
          href: "/app/movies/1",
          title: "Title",
          subtitle: "2024",
          onClick: () => undefined,
        },
      ],
    ]);
    expect(slides[0]?.playLabel).toBe("Play");
    expect(slides[0]?.onPlay).toBeTypeOf("function");
  });
});