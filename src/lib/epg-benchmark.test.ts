import { describe, expect, it } from "vitest";
import {
  buildEpgBenchmarkPlaylist,
  buildMiniXmltvForBenchmark,
} from "@/lib/epg-benchmark-fixture";
import { matchChannelToXmltv } from "@/lib/epg-channel-match";
import { resolveIptvOrgChannel } from "@/lib/iptv-org-epg-index";
import { buildCountryIndexFromXml } from "@/lib/external-epg";

/** Regression floor — raise when matching improves. */
const MIN_MATCH_RATE = 0.72;
const BASELINE_MATCH_RATE = 0.52;

function measureMatchRate(
  playlist: ReturnType<typeof buildEpgBenchmarkPlaylist>,
  index: ReturnType<typeof buildCountryIndexFromXml>
): number {
  const now = Math.floor(Date.now() / 1000);
  let expected = 0;
  let matched = 0;

  for (const ch of playlist) {
    if (!ch.expectMatch) continue;
    expected += 1;
    const r = matchChannelToXmltv(
      index,
      ch.name,
      now - 60,
      now + 86_400,
      2,
      {
        tvgId: ch.tvgId,
        epgChannelId: ch.epgChannelId,
        countryCode: ch.countryCode,
      }
    );
    if (r.programmes.length > 0) matched += 1;
  }

  return expected ? matched / expected : 0;
}

describe("EPG benchmark playlist", () => {
  it("meets minimum match rate on synthetic ~2k list", () => {
    const playlist = buildEpgBenchmarkPlaylist(2000);
    expect(playlist.length).toBe(2000);

    const channelIds = new Set<string>();
    for (const ch of playlist) {
      if (!ch.expectMatch) continue;
      if (ch.tvgId) channelIds.add(ch.tvgId);
      if (ch.epgChannelId) channelIds.add(ch.epgChannelId);
      const org = resolveIptvOrgChannel({
        tvgId: ch.tvgId,
        epgChannelId: ch.epgChannelId,
        rawName: ch.name,
        countryCode: ch.countryCode,
      });
      if (org) channelIds.add(org.channelId);
    }

    const now = Math.floor(Date.now() / 1000);
    const xml = buildMiniXmltvForBenchmark([...channelIds], now);
    const index = buildCountryIndexFromXml(xml, "US");
    const rate = measureMatchRate(playlist, index);

    if (process.env.STREAM_EPG_BENCH_VERBOSE === "1") {
      // eslint-disable-next-line no-console -- benchmark reporting
      console.log(`EPG benchmark match rate: ${(rate * 100).toFixed(1)}%`);
    }
    expect(rate).toBeGreaterThanOrEqual(MIN_MATCH_RATE);
    expect(rate).toBeGreaterThan(BASELINE_MATCH_RATE);
  });
});