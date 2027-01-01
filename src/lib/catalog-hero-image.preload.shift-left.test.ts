import { describe, expect, it } from "vitest";
import {
  catalogHeroImageSrcSet,
  catalogHeroPreloadFromUrl,
} from "@/lib/catalog-hero-image";

describe("catalog hero preload alignment", () => {
  const raw = "https://image.tmdb.org/t/p/w780/backdrop.jpg";

  it("emits matched w780 and w1280 srcset for preload", () => {
    const preload = catalogHeroPreloadFromUrl(raw);
    expect(preload?.href).toContain("w1280");
    expect(preload?.imageSrcSet).toContain("780w");
    expect(preload?.imageSrcSet).toContain("1280w");
    expect(preload?.imageSizes).toBe("100vw");
  });

  it("matches billboard img srcset", () => {
    const srcSet = catalogHeroImageSrcSet(raw);
    const preload = catalogHeroPreloadFromUrl(raw)!;
    expect(srcSet).toBe(preload.imageSrcSet);
  });
});