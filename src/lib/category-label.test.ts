import { describe, expect, it } from "vitest";
import { formatCategoryLabel } from "./category-label";

describe("formatCategoryLabel", () => {
  it.each([
    ["|AS| ARMENIA", "Armenia"],
    ["|AS| PHILIPPINES", "Philippines"],
    ["|EU| FRANCE HEVC", "France HEVC"],
    ["|EU| DAZN LA LIGA", "Europe DAZN LA LIGA"],
    ["|AR| BEIN SPORTS AFC", "BEIN SPORTS AFC"],
    ["|NA| USA GENERAL", "USA GENERAL"],
    ["|AM| CANADA", "Canada"],
    ["|BLN| SERBIA", "Serbia"],
    ["[UK] SPORTS", "United Kingdom SPORTS"],
    ["(ARM) ARMENIA", "Armenia"],
    ["PH | Philippines", "Philippines"],
    ["UK | Asian", "Asian"],
    ["AM| ARMENIA", "Armenia"],
    ["4K UHD", "4K UHD"],
    ["FORMULA 1 + MOTO GP", "FORMULA 1 + MOTO GP"],
    ["Armenia - Հայաստան", "Armenia - Հայաստան"],
  ])("labels %s as %s", (input, expected) => {
    expect(formatCategoryLabel(input)).toBe(expected);
  });

  it("removes stars and flag emoji", () => {
    expect(formatCategoryLabel("★ USA ★")).toBe("USA");
    expect(formatCategoryLabel("🇵🇭 Philippines")).toBe("Philippines");
  });

  it("handles empty input", () => {
    expect(formatCategoryLabel("")).toBe("");
    expect(formatCategoryLabel(null)).toBe("");
  });
});
