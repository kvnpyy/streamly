import { describe, expect, it } from "vitest";
import {
  ISO_3166_ALPHA2_CODES,
  ISO_3166_CATALOG,
} from "@/lib/iso-3166-catalog";
import { ISO_TO_TV_REGION, iso3166CatalogCoversEveryAlpha2 } from "@/lib/iso-country-tv-region";

describe("ISO-3166 completeness", () => {
  it("has all 249 alpha-2 codes with exactly one region each", () => {
    expect(ISO_3166_ALPHA2_CODES).toHaveLength(249);
    expect(iso3166CatalogCoversEveryAlpha2()).toBe(true);
    for (const code of ISO_3166_ALPHA2_CODES) {
      expect(ISO_3166_CATALOG[code], code).toBeTruthy();
      expect(ISO_TO_TV_REGION[code], code).toBeDefined();
    }
    expect(new Set(Object.keys(ISO_TO_TV_REGION)).size).toBe(249);
  });

  it("assigns Caribbean codes BB and BM to Latin America", () => {
    expect(ISO_TO_TV_REGION.BB).toBe("Latin America");
    expect(ISO_TO_TV_REGION.BM).toBe("Latin America");
  });

  it.each(["AG", "AI", "AQ", "AS", "BF", "BI", "BL", "BV", "EH", "GL", "KY", "MG", "MO", "MZ", "RW", "SB", "SC", "SS", "TG", "UM", "WS", "ZM"])(
    "%s is mapped",
    (code) => {
      expect(ISO_TO_TV_REGION[code]).toBeDefined();
    }
  );
});