import { describe, expect, it } from "vitest";
import { normalizeMovieYear } from "./use-movie-collection";

describe("normalizeMovieYear", () => {
  it("trims string years", () => {
    expect(normalizeMovieYear(" 2010 ")).toBe("2010");
    expect(normalizeMovieYear("2010")).toBe("2010");
  });

  it("coerces numeric years without calling .trim on a number", () => {
    // Regression: Sentry JAVASCRIPT-NEXTJS-5M — e.year?.trim is not a function
    expect(normalizeMovieYear(2010)).toBe("2010");
    expect(normalizeMovieYear(2024)).toBe("2024");
  });

  it("returns undefined for empty values", () => {
    expect(normalizeMovieYear(undefined)).toBeUndefined();
    expect(normalizeMovieYear(null)).toBeUndefined();
    expect(normalizeMovieYear("")).toBeUndefined();
    expect(normalizeMovieYear("   ")).toBeUndefined();
  });
});
