import { describe, expect, it } from "vitest";
import {
  categoryMatchesRegion,
  countryIsoToTvRegion,
  resolveChannelCountryIso,
  streamMatchesRegion,
} from "@/lib/geo-continent";
import { filterLiveCategoriesForTvRegion } from "@/lib/tv-simple-browse";
import { filterStreamsForTvRegion } from "@/lib/live-category-shelf";
import type { Category, LiveStream } from "@/lib/xtream-types";

const syntheticCategories: Category[] = [
  { category_id: "us", category_name: "US | Entertainment", parent_id: 0 },
  { category_id: "ca", category_name: "CA | News", parent_id: 0 },
  { category_id: "mx", category_name: "MX | Deportes", parent_id: 0 },
  { category_id: "ao", category_name: "AO | Angola", parent_id: 0 },
  { category_id: "ad", category_name: "AD: Andorra", parent_id: 0 },
  { category_id: "angola", category_name: "Angola", parent_id: 0 },
  { category_id: "bb", category_name: "BB | Barbados", parent_id: 0 },
  { category_id: "bm", category_name: "BM | Bermuda", parent_id: 0 },
  { category_id: "nam", category_name: "Namibia", parent_id: 0 },
  { category_id: "block", category_name: "|NA| USA GENERAL", parent_id: 0 },
  { category_id: "sport", category_name: "Sports", parent_id: 0 },
  { category_id: "misc", category_name: "4K VIP PACK", parent_id: 0 },
];

function ch(
  id: number,
  name: string,
  extra?: Partial<LiveStream>
): LiveStream {
  return {
    stream_id: id,
    name,
    category_id: "sport",
    stream_icon: "",
    stream_type: "live",
    num: id,
    added: "",
    tv_archive: 0,
    ...extra,
  };
}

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
    expect(names).not.toContain("BB | Barbados");
    expect(names).not.toContain("BM | Bermuda");
    expect(names).not.toContain("Namibia");
    expect(names).not.toContain("MX | Deportes");
    expect(names).not.toContain("4K VIP PACK");
  });

  it("unknown geographic titles only appear under Other and All", () => {
    expect(categoryMatchesRegion("4K VIP PACK", "Other")).toBe(true);
    expect(categoryMatchesRegion("4K VIP PACK", "All")).toBe(true);
    expect(categoryMatchesRegion("4K VIP PACK", "North America")).toBe(false);
  });

  it("Maps Namibia (ISO NA) to Africa, not North America", () => {
    expect(countryIsoToTvRegion("NA")).toBe("Africa");
    expect(categoryMatchesRegion("Namibia", "North America")).toBe(false);
  });
});

describe("Sports group splits by per-channel tvg-country", () => {
  const sportsChannels = [
    ch(1, "ESPN HD", { m3u_tvg_country: "US", epg_channel_id: "espn.us" }),
    ch(2, "TV Angola", { m3u_tvg_country: "AO" }),
    ch(3, "Unknown feed"),
  ];

  it("North America only gets US-tagged channel from generic Sports", () => {
    const na = filterStreamsForTvRegion(
      sportsChannels,
      "North America",
      "Sports"
    );
    expect(na.map((c) => c.stream_id)).toEqual([1]);
  });

  it("Other gets channels with no resolvable country", () => {
    const other = filterStreamsForTvRegion(sportsChannels, "Other", "Sports");
    expect(other.map((c) => c.stream_id)).toEqual([3]);
  });

  it("partition across All does not drop channels", () => {
    const allIds = new Set(
      filterStreamsForTvRegion(sportsChannels, "All", "Sports").map(
        (c) => c.stream_id
      )
    );
    const na = filterStreamsForTvRegion(sportsChannels, "North America", "Sports");
    const other = filterStreamsForTvRegion(sportsChannels, "Other", "Sports");
    const africa = filterStreamsForTvRegion(sportsChannels, "Africa", "Sports");
    const union = new Set([
      ...na.map((c) => c.stream_id),
      ...other.map((c) => c.stream_id),
      ...africa.map((c) => c.stream_id),
    ]);
    expect(union.size).toBe(sportsChannels.length);
    expect(allIds.size).toBe(sportsChannels.length);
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

  it("rejects bogus HD suffix on tvg-id", () => {
    expect(
      streamMatchesRegion("NBC", "Sports", "North America", {
        name: "NBC",
        epg_channel_id: "NBC.hd",
      })
    ).toBe(false);
    expect(
      resolveChannelCountryIso({
        tvgId: "NBC.hd",
        channelName: "NBC",
        groupTitle: "Sports",
      })
    ).toBeNull();
  });
});