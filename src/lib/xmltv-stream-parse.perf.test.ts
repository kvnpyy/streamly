import { describe, expect, it } from "vitest";
import { matchChannelToXmltv } from "@/lib/epg-channel-match";
import {
  buildEpgBenchmarkPlaylist,
  buildMiniXmltvForBenchmarkFromPlaylist,
  parseLargeBenchmarkXmltvIncremental,
} from "@/lib/epg-benchmark-fixture";

describe("XMLTV streaming perf (synthetic)", () => {
  it("parses and matches 2000 channels within budget", () => {
    const playlist = buildEpgBenchmarkPlaylist(2000);
    const now = Math.floor(Date.now() / 1000);
    const orgIds = playlist
      .map((ch) => ch.iptvOrgChannelId)
      .filter((id): id is string => Boolean(id));

    const rssBeforeMb = process.memoryUsage().rss / (1024 * 1024);
    const t0 = performance.now();
    const index =
      process.env.STREAM_EPG_BENCH_LARGE === "1"
        ? parseLargeBenchmarkXmltvIncremental(orgIds, now)
        : parseLargeBenchmarkXmltvIncremental(orgIds, now, 2 * 1024 * 1024);
    const parseMs = performance.now() - t0;
    const rssAfterParseMb = process.memoryUsage().rss / (1024 * 1024);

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
    const rssPeakMb = process.memoryUsage().rss / (1024 * 1024);

    expect(index.byChannelId.size).toBeGreaterThan(100);
    const mini = buildMiniXmltvForBenchmarkFromPlaylist(playlist, now);
    expect(mini).toContain('channel id="');
    if (process.env.STREAM_EPG_BENCH_LARGE === "1") {
      expect(totalMs).toBeLessThan(2000);
      const rssDelta = rssPeakMb - rssBeforeMb;
      console.log(
        `XMLTV bench: ${totalMs.toFixed(0)}ms parse=${parseMs.toFixed(0)}ms match=${matchMs.toFixed(0)}ms RSS Δ=${rssDelta.toFixed(0)}MB (peak ${rssPeakMb.toFixed(0)}MB, after parse ${rssAfterParseMb.toFixed(0)}MB)`
      );
      expect(rssDelta).toBeLessThan(150);
    } else {
      expect(totalMs).toBeLessThan(2500);
    }
  });
});