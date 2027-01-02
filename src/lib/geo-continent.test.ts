import { describe, expect, it } from "vitest";
import {
  categoryMatchesRegion,
  coerceTvRegion,
  defaultVodLanguageForCountry,
  defaultVodLanguageForRegion,
  extractCountryCode,
  getCategoryCountryIso,
  getCategoryRegion,
  getStreamRegion,
  sortLiveCategoriesForBrowse,
  streamMatchesRegion,
} from "./geo-continent";
import type { Category } from "./xtream-types";

describe("extractCountryCode", () => {
  it("parses CA and CAN prefixes", () => {
    expect(extractCountryCode("CA | TSN")).toBe("CA");
    expect(extractCountryCode("CAN | Sports")).toBe("CAN");
  });

  it("parses bracketed CANADA via alias", () => {
    expect(extractCountryCode("[CANADA] Entertainment")).toBe("CANADA");
    expect(getCategoryCountryIso("[CANADA] Entertainment")).toBe("CA");
  });
});

describe("getCategoryRegion", () => {
  it("maps Canada-named categories to North America", () => {
    expect(getCategoryRegion("Canada | General")).toBe("North America");
    expect(getCategoryRegion("CA | Sports")).toBe("North America");
    expect(getCategoryRegion("|AM| CANADA GENERAL")).toBe("North America");
    expect(getCategoryCountryIso("|AM| CANADA GENERAL")).toBe("CA");
  });
});

describe("categoryMatchesRegion", () => {
  it("North America includes US and CA categories", () => {
    expect(categoryMatchesRegion("US | Sports", "North America")).toBe(true);
    expect(categoryMatchesRegion("CA | Sports", "North America")).toBe(true);
    expect(categoryMatchesRegion("Canada | News", "North America")).toBe(true);
    expect(categoryMatchesRegion("|AM| CANADA GENERAL", "North America")).toBe(
      true
    );
    expect(categoryMatchesRegion("UK | Sports", "North America")).toBe(false);
  });

  it("excludes EU and ALB provider blocks from North America", () => {
    expect(categoryMatchesRegion("|EU| SWEDEN HD", "North America")).toBe(
      false
    );
    expect(categoryMatchesRegion("|ALB| CHILDREN", "North America")).toBe(
      false
    );
    expect(categoryMatchesRegion("|AM| MEXICO GENERAL", "North America")).toBe(
      false
    );
    expect(categoryMatchesRegion("|EU| SW MAX PPV", "Europe")).toBe(true);
    expect(categoryMatchesRegion("|ALB| DOCUMENTARY", "Europe")).toBe(true);
  });

  it("excludes Balkan provider blocks from North America", () => {
    expect(categoryMatchesRegion("|BLN| BOSNIA", "North America")).toBe(false);
    expect(categoryMatchesRegion("|BLN| CROATIA", "North America")).toBe(false);
    expect(categoryMatchesRegion("|HRV| CROATIA", "North America")).toBe(false);
    expect(categoryMatchesRegion("|MKD| MACEDONIA", "North America")).toBe(
      false
    );
    expect(categoryMatchesRegion("|BLN| BOSNIA", "Europe")).toBe(true);
    expect(categoryMatchesRegion("|BLN| CROATIA", "Europe")).toBe(true);
  });

  it("excludes Arabic and Argentina category labels from North America", () => {
    expect(categoryMatchesRegion("Arabic Entertainment", "North America")).toBe(
      false
    );
    expect(categoryMatchesRegion("|ARABIC| LIVE", "North America")).toBe(false);
    expect(categoryMatchesRegion("ARGENTINA SPORTS", "North America")).toBe(
      false
    );
    expect(categoryMatchesRegion("LATINO USA", "North America")).toBe(false);
    expect(categoryMatchesRegion("Arabic Entertainment", "Middle East")).toBe(
      true
    );
    expect(categoryMatchesRegion("ARGENTINA SPORTS", "Latin America")).toBe(
      true
    );
  });
});

describe("streamMatchesRegion", () => {
  it("North America keeps CA-tagged channels in generic categories", () => {
    expect(streamMatchesRegion("CA: TSN HD", "Sports", "North America")).toBe(
      true
    );
    expect(streamMatchesRegion("TSN", "Sports", "North America")).toBe(true);
    expect(streamMatchesRegion("UK: Sky", "Sports", "North America")).toBe(
      false
    );
  });

  it("North America keeps [EN] 24/7 marathon channels (language tag, not UK)", () => {
    const cat = "[US] 24/7 ENGLISH MOVIES/SERIES 4K";
    expect(categoryMatchesRegion(cat, "North America")).toBe(true);
    expect(streamMatchesRegion("[EN] COBRA KAI", cat, "North America")).toBe(
      true
    );
    expect(streamMatchesRegion("[EN] CHRISTMAS 1 4K", cat, "North America")).toBe(
      true
    );
    expect(getStreamRegion("[EN] COBRA KAI")).toBeNull();
  });

  it("shows generic 24/7 english rows on North America", () => {
    const cat = "24/7 ENGLISH MOVIES";
    expect(categoryMatchesRegion(cat, "North America")).toBe(true);
    expect(streamMatchesRegion("[EN] ARROW", cat, "North America")).toBe(true);
  });

  it("filters Balkan channel labels out of North America generic shelves", () => {
    expect(
      streamMatchesRegion("##### BOSNIA #####", "Sports", "North America")
    ).toBe(false);
    expect(
      streamMatchesRegion("##### CROATIA #####", "Sports", "North America")
    ).toBe(false);
    expect(
      streamMatchesRegion("##### BOSNIA #####", "Sports", "Europe")
    ).toBe(true);
  });

  it("keeps Chile and Dominican Republic out of North America", () => {
    expect(categoryMatchesRegion("Chile", "North America")).toBe(false);
    expect(categoryMatchesRegion("Dominican Republic", "North America")).toBe(
      false
    );
    expect(categoryMatchesRegion("24/7 Chile", "North America")).toBe(false);
    expect(
      categoryMatchesRegion("|AM| DOMINICAN REPUBLIC", "North America")
    ).toBe(false);
    expect(
      streamMatchesRegion(
        "[EN] DOMINICAN REPUBLIC 24/7",
        "24/7 ENGLISH",
        "North America"
      )
    ).toBe(false);
    expect(
      streamMatchesRegion("[EN] CHILEVISION", "24/7 ENGLISH", "North America")
    ).toBe(false);
    expect(
      streamMatchesRegion("[EN] COBRA KAI", "24/7 ENGLISH", "North America")
    ).toBe(true);
  });

  it("filters Angola and Andorra out of North America", () => {
    expect(streamMatchesRegion("AO: TPA Internacional", "Sports", "North America")).toBe(
      false
    );
    expect(streamMatchesRegion("Andorra TV HD", "Entertainment", "North America")).toBe(
      false
    );
    expect(streamMatchesRegion("|AD| Andorra 1", "Europe", "Europe")).toBe(true);
    expect(getStreamRegion("Angola 24")).toBe("Africa");
  });

  it("filters Arabic and Argentina channels out of North America generic shelves", () => {
    expect(
      streamMatchesRegion("beIN Sports HD 1", "Sports", "North America")
    ).toBe(false);
    expect(
      streamMatchesRegion("ARGENTINA: TyC Sports", "Sports", "North America")
    ).toBe(false);
    expect(
      streamMatchesRegion("MBC Action HD", "Entertainment", "North America")
    ).toBe(false);
    expect(
      streamMatchesRegion("ESPN HD", "Sports", "North America")
    ).toBe(true);
  });
});

describe("coerceTvRegion", () => {
  it("maps legacy Canada selection to North America", () => {
    expect(coerceTvRegion("Canada")).toBe("North America");
    expect(coerceTvRegion("North America")).toBe("North America");
  });
});

describe("sortLiveCategoriesForBrowse", () => {
  const cats = (names: string[]): Category[] =>
    names.map((name, i) => ({
      category_id: String(i),
      category_name: name,
    })) as Category[];

  it("boosts Canadian categories when region is North America", () => {
    const sorted = sortLiveCategoriesForBrowse(
      cats(["US | Sports", "CA | News", "Canada | Entertainment", "UK | News"]),
      "North America"
    );
    expect(sorted[0]!.category_name).toMatch(/CA|Canada/i);
  });
});

describe("default VOD language", () => {
  it("defaults Latin America region to Spanish", () => {
    expect(defaultVodLanguageForRegion("Latin America")).toBe("ES");
  });

  it("overrides Brazil (and Portugal) to Portuguese by country", () => {
    expect(defaultVodLanguageForCountry("BR")).toBe("PT");
    expect(defaultVodLanguageForCountry("PT")).toBe("PT");
    expect(defaultVodLanguageForCountry("MX")).toBeNull();
  });
});


describe("country names beat ambiguous region prefixes", () => {
  const armenia = [
    "AM| ARMENIA",
    "[AM] ARMENIA",
    "AM | ARMENIA",
    "|AM| ARMENIA",
    "(AM) ARMENIA",
    "AM ❖ ARMENIA",
    "AM • Armenia",
    "AM ✨ ARMENIA",
    "EU | ARMENIA ",
    "EU| ARMENIA",
    "|AS| ARMENIA",
    "AS | ARMENIA",
    "ARMENIA",
    "Armenia - Հայաստան",
    "ARM: ARMENİA",
  ];
  it.each(armenia)("files %s under Asia", (name) => {
    expect(getCategoryRegion(name)).toBe("Asia");
    expect(categoryMatchesRegion(name, "Asia")).toBe(true);
    expect(categoryMatchesRegion(name, "North America")).toBe(false);
    expect(categoryMatchesRegion(name, "Europe")).toBe(false);
  });

  it.each([
    "AM| ARMENIA",
    "|AS| PHILIPPINES",
    "AS | PHILIPPINE",
    "EU | PHILIPPINES",
    "PH| PHILIPINES ᴴᴰ/ᴿᴬᵂ",
    "[PH] PHILIPENNES",
    "FILIPINO",
    "AM | AZERBAIJAN",
    "EU | KAZAKHSTAN",
    "|AS| MALAYSIA",
    "24/7 | MALASIA",
    "AM| SRI LANKA",
    "|AM| NEPAL",
    "EU| SINGAPORE",
    "AM| AFGHANISTAN",
  ])("files %s under Asia", (name) => {
    expect(getCategoryRegion(name)).toBe("Asia");
  });

  it("keeps genuine Americas prefixes in the Americas", () => {
    expect(getCategoryRegion("AM| USA")).toBe("North America");
    expect(getCategoryRegion("|AM| USA GENERAL")).toBe("North America");
    expect(getCategoryRegion("[AM] CANADA")).toBe("North America");
    expect(getCategoryRegion("|AM| BRAZIL")).toBe("Latin America");
    expect(getCategoryRegion("AM| MEXICO")).toBe("Latin America");
    expect(getCategoryRegion("|AM| ARGENTINA")).toBe("Latin America");
    expect(categoryMatchesRegion("AM| USA", "Asia")).toBe(false);
  });

  it("routes |AS| and EU | prefixes reliably", () => {
    expect(getCategoryRegion("|AS| SPORTS")).toBe("Asia");
    expect(getCategoryRegion("AS | NEWS")).toBe("Asia");
    expect(getCategoryRegion("AS | ASIA")).toBe("Asia");
    expect(getCategoryRegion("EU | FRANCE")).toBe("Europe");
    expect(getCategoryRegion("|EU| DAZN LA LIGA")).toBe("Europe");
    expect(getCategoryRegion("EU | GENERAL")).toBe("Europe");
    expect(getCategoryRegion("EU| GERMANY")).toBe("Europe");
  });

  it("does not turn plain Europe or Americas names into Asia", () => {
    expect(getCategoryRegion("UK | Asian")).toBe("Europe");
    expect(getCategoryRegion("US | Asian")).toBe("North America");
    expect(getCategoryRegion("PH | Philippines")).toBe("Asia");
    expect(getCategoryRegion("Sports")).toBeNull();
  });

  it("applies to channel names too", () => {
    expect(getStreamRegion("AM| ARMENIA 1 HD")).toBe("Asia");
    expect(getStreamRegion("AM| USA ESPN")).toBe("North America");
    expect(streamMatchesRegion("AM| ARMENIA 1", "|AS| GENERAL", "Asia")).toBe(true);
  });
});

