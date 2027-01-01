import { describe, expect, it } from "vitest";
import {
  catalogHeroImageSrcSet,
  catalogHeroPreloadFromUrl,
} from "@/lib/catalog-hero-image";
import { buildHomeHeroSlidePool } from "@/lib/catalog-hero-featured";

describe("catalog hero preload alignment", () => {
  const raw = "https://image.tmdb.org/t/p/w780/backdrop.jpg";

  it("emits matched w780 and w1280 srcset for preload", () => {
    const preload = catalogHeroPreloadFromUrl(raw);
    expect(preload?.href).toContain("w780");
    expect(preload?.imageSrcSet).toContain("780w");
    expect(preload?.imageSrcSet).toContain("1280w");
    expect(preload?.imageSizes).toBe("(max-width: 640px) 100vw, 100vw");
  });

  it("matches billboard img srcset", () => {
    const srcSet = catalogHeroImageSrcSet(raw);
    const preload = catalogHeroPreloadFromUrl(raw)!;
    expect(srcSet).toBe(preload.imageSrcSet);
  });

  it("uses the featured slide from the home hero pool", () => {
    const shelves = {
      trending: [
        {
          imdbId: "tt0111161",
          title: "Audit Film A",
          poster: raw,
          year: "1994",
        },
      ],
      top: [],
      genreShelves: [],
    };
    const pool = buildHomeHeroSlidePool(shelves, shelves);
    const slide = pool[0]!;
    const preload = catalogHeroPreloadFromUrl(slide.backdrop ?? slide.poster)!;
    expect(preload.href).toContain("w780");
    expect(preload.imageSrcSet).toBe(catalogHeroImageSrcSet(raw));
  });
});