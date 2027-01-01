import { describe, expect, it } from "vitest";
import { tmdbProfileForHeroViewport, tmdbSizedImageUrl } from "@/lib/tmdb-image-size";

describe("tmdb hero image sizing", () => {
  it("uses w780 on narrow viewports", () => {
    expect(tmdbProfileForHeroViewport(390)).toBe("w780");
    expect(
      tmdbSizedImageUrl(
        "https://image.tmdb.org/t/p/original/abc.jpg",
        "w780"
      )
    ).toContain("/t/p/w780/");
  });

  it("uses w1280 on desktop", () => {
    expect(tmdbProfileForHeroViewport(1440)).toBe("w1280");
  });
});