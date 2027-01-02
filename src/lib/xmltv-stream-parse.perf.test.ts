import { describe, expect, it } from "vitest";
import { parseXmltvChunk, createEmptyXmltvIndex } from "@/lib/xmltv-stream-parse";
import { matchChannelToXmltv } from "@/lib/epg-channel-match";
import {
  buildEpgBenchmarkPlaylist,
  buildMiniXmltvForBenchmark,
} from "@/lib/epg-benchmark-fixture";
import { resolveIptvOrgChannel } from "@/lib/iptv-org-epg-index";

/** Roughly 100 MB of padding + real programme rows (CI uses a smaller slice). */
function buildLargeXmltvPayload(programmeChannelIds: string[], nowSec: number): string {
  const padTarget = process.env.STREAM_EPG_BENCH_LARGE === "1" ? 100 * 1024 * 1024 : 2 * 1024 * 1024;
  const filler = "<!--" + "x".repeat(Math.max(0, padTarget - 50_000)) + "-->";
  const core = buildMiniXmltvForBenchmark(programmeChannelIds, nowSec);
  return core.replace("</tv>", filler + "</tv>");
}

describe("XMLTV streaming perf (synthetic)", () => {
  it("parses and matches 2000 channels within budget", () => {
    const playlist = buildEpgBenchmarkPlaylist(2000);
    const ids = new Set<string>();
    for (const ch of playlist) {
      if (!ch.expectMatch) continue;
      const org = resolveIptvOrgChannel({
        tvgId: ch.tvgId,
        epgChannelId: ch.epgChannelId,
        rawName: ch.name,
        countryCode: ch.countryCode,
      });
      if (org) ids.add(org.channelId);
      if (ch.tvgId) ids.add(ch.tvgId);
    }
    const now = Math.floor(Date.now() / 1000);
    const xml = buildLargeXmltvPayload([...ids], now);
    const t0 = performance.now();
    const index = createEmptyXmltvIndex("US");
    parseXmltvChunk(index, xml);
    const parseMs = performance.now() - t0;

    const t1 = performance.now();
    for (const ch of playlist) {
      matchChannelToXmltv(index, ch.name, now - 60, now + 86_400, 2, {
        tvgId: ch.tvgId,
        epgChannelId: ch.epgChannelId,
        countryCode: ch.countryCode,
      });
    }
    const matchMs = performance.now() - t1;
    const totalMs = parseMs + matchMs;

    expect(index.byChannelId.size).toBeGreaterThan(100);
    if (process.env.STREAM_EPG_BENCH_LARGE === "1") {
      expect(totalMs).toBeLessThan(2000);
    } else {
      expect(totalMs).toBeLessThan(1500);
    }
  });
});