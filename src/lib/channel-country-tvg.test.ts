import { describe, expect, it } from "vitest";
import { countryFromTvgId } from "@/lib/channel-country";
import {
  resolveChannelCountryIso,
  streamMatchesRegion,
} from "@/lib/geo-continent";

describe("countryFromTvgId suffix parsing", () => {
  it.each([
    ["NBC.hd", null],
    ["BBCNewsHD", null],
    ["Sky.News.uk", "GB"],
    ["CNN.us@HD", "US"],
    ["HBO.la", null],
  ] as const)("%s → %s", (id, iso) => {
    expect(countryFromTvgId(id)).toBe(iso);
  });
});

describe("per-channel region via tvg-country in generic Sports group", () => {
  it("puts ESPN (US tvg-country) in North America, not Africa", () => {
    const ch = {
      name: "ESPN HD",
      m3u_tvg_country: "US",
      epg_channel_id: "espn.us",
    };
    expect(
      streamMatchesRegion(ch.name, "Sports", "North America", ch)
    ).toBe(true);
    expect(streamMatchesRegion(ch.name, "Sports", "Africa", ch)).toBe(false);
    expect(
      resolveChannelCountryIso({
        tvgCountry: "US",
        groupTitle: "Sports",
        channelName: ch.name,
      })
    ).toBe("US");
  });
});