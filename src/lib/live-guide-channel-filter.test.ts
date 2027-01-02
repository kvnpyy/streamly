import { describe, expect, it } from "vitest";
import {
  channelHasGuideInNext24h,
  filterLiveStreamsForGuideCoverage,
} from "@/lib/live-guide-channel-filter";
import type { LiveStream } from "@/lib/xtream-types";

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

describe("live guide channel filter", () => {
  const now = Math.floor(Date.now() / 1000);

  it("defaults to hiding streams with no guide signals", () => {
    const rows = [
      stream({ stream_id: 1, name: "ZZZ Unknown 999", epg_channel_id: "" }),
      stream({ stream_id: 2, name: "CNN HD", epg_channel_id: "cnn.us" }),
    ];
    const filtered = filterLiveStreamsForGuideCoverage(rows, false, () => null, now);
    expect(filtered.map((s) => s.stream_id)).toEqual([2]);
  });

  it("shows every channel when show-all is enabled", () => {
    const rows = [stream({ stream_id: 1, name: "ZZZ" })];
    expect(
      filterLiveStreamsForGuideCoverage(rows, true, () => null, now).length
    ).toBe(1);
  });

  it("recognizes iptv-org coverage when the channel name names a country", () => {
    const ch = stream({ stream_id: 6, name: "[US] CNN HD" });
    expect(channelHasGuideInNext24h(ch, now, null)).toBe(true);
  });

  it("treats fresh cached titles as guide coverage", () => {
    const ch = stream({ stream_id: 5, name: "Local" });
    expect(
      channelHasGuideInNext24h(ch, now, {
        title: "Morning",
        at: Date.now(),
        endSec: now + 3600,
      })
    ).toBe(true);
  });
});