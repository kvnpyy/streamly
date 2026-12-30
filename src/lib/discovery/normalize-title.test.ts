import { describe, expect, it } from "vitest";
import { extractYear } from "./normalize-title";

describe("extractYear", () => {
  it("reads a four-digit year from a string", () => {
    expect(extractYear("2010")).toBe("2010");
    expect(extractYear("Inception (2010)")).toBe("2010");
  });

  it("accepts numeric year from Xtream payloads", () => {
    expect(extractYear(2010)).toBe("2010");
    expect(extractYear(1999)).toBe("1999");
  });

  it("returns undefined for empty or non-year values", () => {
    expect(extractYear(undefined)).toBeUndefined();
    expect(extractYear(null)).toBeUndefined();
    expect(extractYear("")).toBeUndefined();
    expect(extractYear("   ")).toBeUndefined();
    expect(extractYear("no-year-here")).toBeUndefined();
  });
});
