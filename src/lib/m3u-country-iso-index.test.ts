import { describe, expect, it } from "vitest";
import {
  alpha2FromIsoIndex,
  isoIndexFromAlpha2,
  isoIndexFromTvgCountryBytes,
  isoIndexFromTvgIdBytes,
  resolveIsoIndexFromExtinfBytes,
} from "@/lib/m3u-country-iso-index";
import { countryFromTvgId } from "@/lib/channel-country";

function buf(s: string): Buffer {
  return Buffer.from(s, "utf8");
}

describe("isoIndexFromTvgIdBytes", () => {
  it.each([
    ["NBC.hd", null],
    ["BBCNewsHD", null],
    ["Sky.News.uk", "GB"],
    ["CNN.us@HD", "US"],
    ["HBO.la", null],
  ] as const)("%s → %s", (id, iso) => {
    const b = buf(id);
    const idx = isoIndexFromTvgIdBytes(b, 0, b.length);
    expect(alpha2FromIsoIndex(idx) ?? null).toBe(iso);
    expect(countryFromTvgId(id)).toBe(iso);
  });
});

describe("isoIndexFromTvgCountryBytes", () => {
  it("parses US and UK alias", () => {
    const us = buf("us");
    expect(alpha2FromIsoIndex(isoIndexFromTvgCountryBytes(us, 0, us.length))).toBe(
      "US"
    );
    const uk = buf("UK");
    expect(alpha2FromIsoIndex(isoIndexFromTvgCountryBytes(uk, 0, uk.length))).toBe(
      "GB"
    );
  });
});

describe("resolveIsoIndexFromExtinfBytes", () => {
  it("prefers tvg-country over tvg-id suffix", () => {
    const country = buf("CA");
    const id = buf("espn.us");
    const fromId = resolveIsoIndexFromExtinfBytes(
      id,
      0,
      0,
      0,
      id.length
    );
    expect(alpha2FromIsoIndex(fromId)).toBe("US");
    const both = Buffer.concat([country, id]);
    const fromBoth = resolveIsoIndexFromExtinfBytes(
      both,
      0,
      country.length,
      country.length,
      both.length
    );
    expect(alpha2FromIsoIndex(fromBoth)).toBe("CA");
  });
});