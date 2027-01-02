import { describe, expect, it } from "vitest";
import type { CountryIndex } from "./external-epg";
import { buildCountryIndexFromXml, lookupChannel, normalizeChannelName } from "./external-epg";
import { formatXmltvTimestamp } from "@/lib/epg-benchmark-fixture";

function idx(
  partial: Pick<CountryIndex, "byName"> & {
    programmes: Map<string, Array<{ title: string }>>;
  }
): CountryIndex {
  const now = 1_700_000_000;
  const start = formatXmltvTimestamp(now);
  const stop = formatXmltvTimestamp(now + 3600);
  const lines = ['<?xml version="1.0"?>', "<tv>"];
  for (const [norm, ids] of partial.byName.entries()) {
    for (const id of ids) {
      lines.push(`<channel id="${id}"><display-name>${norm}</display-name></channel>`);
    }
  }
  for (const [id, progs] of partial.programmes.entries()) {
    for (const p of progs) {
      lines.push(
        `<programme channel="${id}" start="${start}" stop="${stop}"><title>${p.title}</title></programme>`
      );
    }
  }
  lines.push("</tv>");
  return buildCountryIndexFromXml(lines.join(""), "US", now);
}

describe("normalizeChannelName", () => {
  it("maps Eastern/Western to East/West like IPTV feed names", () => {
    expect(normalizeChannelName("ABC Eastern USA")).toBe("abc east usa");
    expect(normalizeChannelName("NBC Western HD")).toBe("nbc west");
  });

  it("maps compound …ern regions to short forms", () => {
    expect(normalizeChannelName("CBS Southeastern USA")).toBe("cbs southeast usa");
    expect(normalizeChannelName("FOX Northwestern")).toBe("fox northwest");
  });
});

describe("lookupChannel", () => {
  const now = 1_700_000_000;

  it("matches A&E-style names via collapsed letter variant", () => {
    const index = idx({
      byName: new Map([["ae", ["ch-ae"]]]),
      programmes: new Map([
        ["ch-ae", [{ title: "Show" }]],
      ]),
    });
    const r = lookupChannel(index, "[USA] A&E HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.matchedName).toBe("ae");
  });

  it("matches multi-token names when tokens are not contiguous (e.g. Fox West)", () => {
    const index = idx({
      byName: new Map([
        ["fox sports west national hd", ["ch-fw"]],
      ]),
      programmes: new Map([
        ["ch-fw", [{ title: "Local News" }]],
      ]),
    });
    const r = lookupChannel(index, "[USA] FOX WEST HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.matchedName).toBe("fox sports west national");
  });

  it("does not match a similar idle channel when only another row has programmes", () => {
    const index = idx({
      byName: new Map([
        ["cnn usa hd", ["ch-cnn"]],
        ["cnn headline news", ["ch-hln"]],
      ]),
      programmes: new Map([
        ["ch-cnn", [{ title: "News" }]],
        ["ch-hln", []],
      ]),
    });
    const r = lookupChannel(index, "US: CNN USA HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.programmes[0]?.channelId).toBe("ch-cnn");
  });

  it("falls back when normalized iptv name is substring of XMLTV display key", () => {
    const index = idx({
      byName: new Map([
        ["national abc east feed hd", ["ch-abc"]],
      ]),
      programmes: new Map([
        ["ch-abc", [{ title: "News" }]],
      ]),
    });
    const r = lookupChannel(index, "[USA] ABC EAST HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.matchedName).toBe("national abc east feed");
  });

  it("falls back to parent network when regional feed name has no programmes", () => {
    const index = idx({
      byName: new Map([
        ["bet east hd", ["ch-bet-east-empty"]],
        ["bet", ["ch-bet-main"]],
      ]),
      programmes: new Map([
        ["ch-bet-east-empty", []],
        ["ch-bet-main", [{ title: "Evening" }]],
      ]),
    });
    const r = lookupChannel(index, "[USA] BET EAST HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.matchedName).toBe("bet");
  });

  it("matches ABC when XMLTV uses Eastern spelling (no contiguous 'abc east')", () => {
    const index = idx({
      byName: new Map([["abc eastern usa", ["ch-abc-us"]]]),
      programmes: new Map([
        ["ch-abc-us", [{ title: "World News Now" }]],
      ]),
    });
    const r = lookupChannel(index, "[USA] ABC EAST HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.matchedName).toBe("abc east usa");
  });

  it("matches 3-letter network token after stripping regional suffix", () => {
    const index = idx({
      byName: new Map([["abc america hd", ["ch-am"]]]),
      programmes: new Map([
        ["ch-am", [{ title: "Daytime" }]],
      ]),
    });
    const r = lookupChannel(index, "[USA] ABC WEST HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.matchedName).toBe("abc america");
  });

  it("matches feeds when XMLTV uses Southeastern spelling", () => {
    const index = idx({
      byName: new Map([["nbc southeastern usa", ["ch-se"]]]),
      programmes: new Map([
        ["ch-se", [{ title: "Late Night" }]],
      ]),
    });
    const r = lookupChannel(index, "[USA] NBC SOUTHEAST HD", now - 60, now + 7200);
    expect(r.programmes.length).toBeGreaterThan(0);
    expect(r.matchedName).toBe("nbc southeast usa");
  });
});