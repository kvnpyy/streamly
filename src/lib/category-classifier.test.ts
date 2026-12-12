import { describe, expect, it } from "vitest";
import {
  classifyCategory,
  getOtherCategoryResolver,
  setOtherCategoryResolver,
  splitLeadingCode,
} from "./category-classifier";
import { formatCategoryLabel } from "./category-label";

const region = (name: string) => classifyCategory(name).region;

describe("classifyCategory across provider naming styles", () => {
  it.each([
    ["|AS| ARMENIA", "Asia"],
    ["AS| INDIA", "Asia"],
    ["IN: Hindi", "Asia"],
    ["ASIA - PHILIPPINES", "Asia"],
    ["PINOY", "Asia"],
    ["[PH] PHILIPENNES", "Asia"],
    ["PH| PHILIPINES ᴴᴰ/ᴿᴬᵂ", "Asia"],
    ["DESI", "Asia"],
    ["AM| ARMENIA", "Asia"],
    ["EU | ARMENIA", "Asia"],
    ["|EU| GEORGIE", "Asia"],
    ["🇵🇰 Pakistan", "Asia"],
    ["ARABIC", "Middle East"],
    ["|AR| MOROCCO", "Africa"],
    ["|AR| BEIN SPORTS AFC", "Middle East"],
    ["AR| ARGENTINA ᴿᴬᵂ", "Latin America"],
    ["|SA| CARRIBEAN", "Latin America"],
    ["|SA| LATINO", "Latin America"],
    ["LATINO", "Latin America"],
    ["★ USA ★", "North America"],
    ["|NA| USA GENERAL", "North America"],
    ["|AM| CANADA", "North America"],
    ["UK| GENERAL", "Europe"],
    ["|EU| DAZN LA LIGA", "Europe"],
    ["|BLN| BOSNIA", "Europe"],
    ["FR: CANAL+", "Europe"],
    ["AU| AUSTRALIA", "Oceania"],
  ])("%s -> %s", (name, expected) => {
    expect(region(name)).toBe(expected);
  });

  it.each(["4K", "VIP", "4K UHD", "FORMULA 1 + MOTO GP", "|EN| 24/7 ENGLISH 4K", "FOR ADULTS", ""])(
    "%s is Other",
    (name) => {
      expect(region(name)).toBe("Other");
    }
  );

  it("reads delimited leading codes", () => {
    expect(splitLeadingCode("|AS| ARMENIA")?.code).toBe("AS");
    expect(splitLeadingCode("AS| INDIA")?.code).toBe("AS");
    expect(splitLeadingCode("[UK] SPORTS")?.code).toBe("UK");
    expect(splitLeadingCode("IN: Hindi")?.code).toBe("IN");
    expect(splitLeadingCode("Sports")).toBeNull();
  });

  it("a country name beats an ambiguous prefix", () => {
    expect(classifyCategory("AM| ARMENIA").countryKey).toBe("AM");
    expect(classifyCategory("|AM| CANADA").countryKey).toBe("CA");
  });
});

describe("optional resolver hook", () => {
  it("is empty by default and can be registered without being called", () => {
    expect(getOtherCategoryResolver()).toBeNull();
    const resolver = async () => ({});
    setOtherCategoryResolver(resolver);
    expect(getOtherCategoryResolver()).toBe(resolver);
    setOtherCategoryResolver(null);
    expect(getOtherCategoryResolver()).toBeNull();
  });
});

describe("labels", () => {
  it("shows Armenia, not the raw prefix", () => {
    expect(formatCategoryLabel("|AS| ARMENIA")).toBe("Armenia");
  });
});
