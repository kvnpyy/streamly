import { describe, expect, it } from "vitest";
import { buildCountryIndexFromXml } from "@/lib/external-epg";
import { computeGuideCoverageFromIndex } from "@/lib/live-guide-coverage-server";
import {
  buildGuideCoverageRegressionXmltv,
  GUIDE_FIXTURE_CHANNELS,
} from "@/lib/live-guide-coverage-fixture";
import {
  filterLiveStreamsByGuideSet,
  filterLiveShelvesByGuideSet,
} from "@/lib/live-guide-channel-filter";
import type { LiveStream } from "@/lib/xtream-types";
import type { LiveShelfMeta } from "@/lib/live-category-shelf";

function stream(partial: Partial<LiveStream> & { stream_id: number; name: string }): LiveStream {
  return {
    num: 1,
    stream_type: "live",
    stream_icon: "",
    added: "",
    category_id: "1",
    tv_archive: 0,
    ...partial,
  };
}

describe("live guide channel filter (XMLTV programmes)", () => {
  const now = Math.floor(Date.now() / 1000);
  const index = buildCountryIndexFromXml(
    buildGuideCoverageRegressionXmltv(now),
    "US",
    now
  );

  const fixtureRows = [
    stream({ stream_id: 1, name: "US: HBO East HD" }),
    stream({ stream_id: 2, name: "US: CNN USA HD" }),
    stream({ stream_id: 3, name: "[US] ESPN HD" }),
    stream({
      stream_id: 4,
      name: "US: Fox News Channel HD",
    }),
    stream({
      stream_id: 5,
      name: "Provider Id Only Channel",
      epg_channel_id: GUIDE_FIXTURE_CHANNELS.providerIdOnly,
    }),
  ];

  const { withGuide } = computeGuideCoverageFromIndex(index, fixtureRows, now);
  const guideSet = new Set(withGuide);

  it("shows only channels with programmes in the next 24h", () => {
    expect(guideSet.has(1)).toBe(true);
    expect(guideSet.has(2)).toBe(true);
    expect(guideSet.has(3)).toBe(false);
    expect(guideSet.has(4)).toBe(false);
    expect(guideSet.has(5)).toBe(false);
  });

  it("filters browse rows using the server coverage set", () => {
    const filtered = filterLiveStreamsByGuideSet(
      fixtureRows,
      false,
      guideSet,
      true
    );
    expect(filtered.map((s) => s.stream_id)).toEqual([1, 2]);
  });

  it("shows every channel when show-all is enabled", () => {
    expect(
      filterLiveStreamsByGuideSet(fixtureRows, true, guideSet, true).length
    ).toBe(fixtureRows.length);
  });

  it("does not cap shelf totals to preview length", () => {
    const shelves: LiveShelfMeta[] = [
      {
        id: "s1",
        title: "News",
        preview: fixtureRows.slice(0, 2),
        total: 500,
      },
    ];
    const filtered = filterLiveShelvesByGuideSet(shelves, false, guideSet, true);
    expect(filtered[0]?.total).toBe(500);
    expect(filtered[0]?.preview).toHaveLength(2);
  });
});