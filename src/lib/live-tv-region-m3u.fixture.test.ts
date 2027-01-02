import { describe, expect, it } from "vitest";
import { resolveChannelCountryIso } from "@/lib/channel-country";
import { categoryMatchesRegion, countryIsoToTvRegion } from "@/lib/geo-continent";
import { filterLiveCategoriesForTvRegion } from "@/lib/tv-simple-browse";
import type { Category } from "@/lib/xtream-types";

const syntheticCategories: Category[] = [
  { category_id: "us", category_name: "US | Entertainment", parent_id: 0 },
  { category_id: "ca", category_name: "CA | News", parent_id: 0 },
  { category_id: "mx", category_name: "MX | Deportes", parent_id: 0 },
  { category_id: "ao", category_name: "AO | Angola", parent_id: 0 },
  { category_id: "ad", category_name: "AD: Andorra", parent_id: 0 },
  { category_id: "na", category_name: "Angola", parent_id: 0 },
  { category_id: "ao2", category_name: "AO | Sport", parent_id: 0 },
  { category_id: "ad2", category_name: "Andorra", parent_id: 0 },
  { category_id: "nam", category_name: "NA | Namibia", parent_id: 0 },
  { category_id: "nam2", category_name: "Namibia", parent_id: 0 },
  { category_id: "block", category_name: "|NA| USA GENERAL", parent_id: 0 },
  { category_id: "sport", category_name: "Sports", parent_id: 0 },
];

describe("synthetic M3U group-title region filter (North America)", () => {
  it("lists only North-America-region categories plus non-geographic buckets", () => {
    const names = filterLiveCategoriesForTvRegion(
      syntheticCategories,
      "North America"
    ).map((c) => c.category_name);

    expect(names).toContain("US | Entertainment");
    expect(names).toContain("CA | News");
    expect(names).toContain("|NA| USA GENERAL");
    expect(names).toContain("Sports");

    expect(names).not.toContain("AO | Angola");
    expect(names).not.toContain("AD: Andorra");
    expect(names).not.toContain("Angola");
    expect(names).not.toContain("AO | Sport");
    expect(names).not.toContain("Andorra");
    expect(names).not.toContain("NA | Namibia");
    expect(names).not.toContain("Namibia");
    // Mexico is Latin America in the provider table.
    expect(names).not.toContain("MX | Deportes");
  });

  it("resolves ISO country from tvg-country, tvg-id suffix, and group-title", () => {
    expect(
      resolveChannelCountryIso({
        tvgCountry: "ao",
        groupTitle: "Sports",
        channelName: "Some channel",
      })
    ).toBe("AO");

    expect(
      resolveChannelCountryIso({
        tvgId: "cnn.us",
        channelName: "CNN",
      })
    ).toBe("US");

    expect(
      resolveChannelCountryIso({
        groupTitle: "AD | Local",
        channelName: "TV",
      })
    ).toBe("AD");
  });

  it("maps Namibia (ISO NA) to Africa, not North America", () => {
    expect(countryIsoToTvRegion("NA")).toBe("Africa");
    expect(categoryMatchesRegion("NA | Namibia", "North America")).toBe(false);
    expect(categoryMatchesRegion("Namibia", "North America")).toBe(false);
  });
});