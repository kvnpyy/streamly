import { describe, expect, it } from "vitest";
import {
  buildXtreamVodColumns,
  materializeAllVodStreams,
  materializeXtreamVodStream,
} from "@/lib/xtream-compact-catalog";
import { bundleVodWithIndex } from "@/lib/vod-catalog-bundle";

describe("xtream compact vod catalog", () => {
  it("round-trips vod rows without retaining stream objects in columns", () => {
    const bundle = bundleVodWithIndex(
      [{ category_id: "9", category_name: "Action", parent_id: 0 }],
      [
        {
          num: 1,
          stream_id: 42,
          name: "Demo Film",
          stream_type: "movie",
          category_id: "9",
          stream_icon: "http://cdn.example/p.png",
          added: "1700000001",
          rating: "7.5",
          rating_5based: 3.8,
          title: "Demo",
          year: "2024",
          container_extension: "mkv",
          direct_source: "http://cdn.example/movie.mkv",
        },
      ]
    );
    const columns = buildXtreamVodColumns(bundle);
    const one = materializeXtreamVodStream(columns, 42);
    expect(one?.name).toBe("Demo Film");
    expect(one?.container_extension).toBe("mkv");
    const all = materializeAllVodStreams(columns);
    expect(all).toHaveLength(1);
    expect(all[0]?.stream_id).toBe(42);
    expect(columns.store.length).toBeLessThan(4096);
  });
});