import { describe, expect, it } from "vitest";
import type { LiveStream } from "@/lib/xtream-types";
import { heapUsedAfterGc, mb } from "@/lib/gc-heap-test-utils";
import { streamByIdMapForCatalog } from "@/lib/live-catalog-stream-map";

function bigCatalog(tag: number, n: number): LiveStream[] {
  return Array.from({ length: n }, (_, i) => ({
    num: i + 1,
    stream_id: tag * 1_000_000 + i,
    name: `Channel ${tag}-${i} · 1080p HD premium`,
    stream_type: "live" as const,
    category_id: String((i % 80) + 1),
    stream_icon: `http://cdn.example/${tag}/${i}.png`,
    added: "1700000000",
    tv_archive: 0 as const,
    direct_source: `http://cdn.example/live/${tag}/${i}/index.m3u8`,
  }));
}

describe("live catalog stream map retained heap", () => {
  it("does not keep stream-by-id maps after callers drop references", () => {
    const baseline = heapUsedAfterGc();

    for (let c = 0; c < 6; c++) {
      const streams = bigCatalog(c, 12_000);
      streamByIdMapForCatalog(streams);
    }

    const retainedMb = mb(heapUsedAfterGc() - baseline);
    console.info(`[retained-heap] live-stream-map retainedMb=${retainedMb.toFixed(2)}`);
    expect(retainedMb).toBeLessThan(40);
  });
});