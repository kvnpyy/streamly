import { describe, expect, it } from "vitest";
import {
  matchChannelToXmltv,
  normalizeChannelName,
} from "@/lib/epg-channel-match";
import {
  buildMiniXmltvForBenchmark,
} from "@/lib/epg-benchmark-fixture";
import { buildCountryIndexFromXml } from "@/lib/external-epg";

describe("normalizeChannelName (extended)", () => {
  it("strips +1 and pipe country prefixes", () => {
    expect(normalizeChannelName("|UK| BBC One FHD")).toBe("bbc one");
    expect(normalizeChannelName("CNN +1 HD")).toBe("cnn");
  });

  it("strips timeshift markers", () => {
    expect(normalizeChannelName("HBO Timeshift")).toBe("hbo");
    expect(normalizeChannelName("FX Catch Up")).toBe("fx");
  });
});

describe("matchChannelToXmltv iptv-org id", () => {
  it("matches by tvg-id before fuzzy name", () => {
    const now = Math.floor(Date.now() / 1000);
    const xmltvId = "464802";
    const xml = buildMiniXmltvForBenchmark(["CNN.us"], now).replace(
      /channel id="[^"]+"/,
      `channel id="${xmltvId}"`
    ).replace(
      /programme channel="[^"]+"/,
      `programme channel="${xmltvId}"`
    );
    const index = buildCountryIndexFromXml(xml, "US");
    const r = matchChannelToXmltv(
      index,
      "Totally Wrong Label HD",
      now - 60,
      now + 86_400,
      4,
      { tvgId: xmltvId, countryCode: "US" }
    );
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.source).toBe("iptv-org-id");
  });
});