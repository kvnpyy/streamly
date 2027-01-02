import { describe, expect, it } from "vitest";
import { M3uCountryIsoByteMemo } from "@/lib/m3u-country-iso-memo";
import {
  ingestExtinfLine,
  ingestUrlLine,
  parseExtinfLineBytes,
  type M3uByteCatalogSink,
} from "@/lib/m3u-playlist-scan-bytes";
import { createM3uCatalogBuildScratch } from "@/lib/m3u-compact-catalog";
import { alpha2FromIsoIndex, ISO_INDEX_UNKNOWN } from "@/lib/m3u-country-iso-index";
import { GroupTitleIntern } from "@/lib/m3u-playlist-scan-bytes";

describe("parseExtinfLineBytes single pass", () => {
  it("reads tvg-country and resolves country index on pending fields via extinf ingest path", () => {
    const line = Buffer.from(
      '#EXTINF:-1 tvg-id="espn.us" tvg-country="US" group-title="Sports",ESPN HD',
      "utf8"
    );
    const fields = parseExtinfLineBytes(line, 0, line.length);
    expect(fields).toBeTruthy();
    expect(
      line.subarray(fields!.tvgCountryOff, fields!.tvgCountryEnd).toString()
    ).toBe("US");
    expect(fields!.countryIsoIndex).toBe(ISO_INDEX_UNKNOWN);

    const sink: M3uByteCatalogSink = {
      stats: { lineCount: 0, liveCount: 0, vodSkipped: 0, invalidLines: 0 },
      resolveChannelCountryIso: true,
      countryIsoMemo: new M3uCountryIsoByteMemo(),
      scratch: createM3uCatalogBuildScratch(),
      categories: [],
      groupToCategoryIndex: new Map(),
      categoryIdByIndex: [],
      countByCategoryId: {},
      intern: new GroupTitleIntern(),
      nextCategoryNum: 1,
      sawHeader: false,
      expected: 0,
      writeIndex: 0,
    };
    const pending = ingestExtinfLine(sink, line, 0, line.length);
    expect(pending?.countryIsoIndex).toBeGreaterThan(0);
    expect(alpha2FromIsoIndex(pending!.countryIsoIndex)).toBe("US");
    ingestUrlLine(
      sink,
      Buffer.from("http://example.test/x.m3u8"),
      0,
      28,
      pending,
      { maxLive: 10, onLiveRow: () => {} }
    );
    expect(sink.scratch.countryIso[0]).toBeGreaterThan(0);
  });
});