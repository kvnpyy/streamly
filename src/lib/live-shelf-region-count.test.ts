import { describe, expect, it } from "vitest";
import {
  categoryYieldsRegionalShelfPreview,
  collectRegionalShelfPreview,
} from "@/lib/live-category-shelf";
import type { LiveStream } from "@/lib/xtream-types";

describe("shelf region category counts", () => {
  const streams: LiveStream[] = [
    {
      stream_id: 1,
      name: "US Channel",
      category_id: "1",
      m3u_tvg_country: "US",
      stream_icon: "",
      stream_type: "live",
      num: 1,
      added: "",
      tv_archive: 0,
    },
  ];
  const byId = new Map(streams.map((s) => [s.stream_id, s]));

  it("Asia has zero shelvable categories when only NA channels exist", () => {
    const yields = categoryYieldsRegionalShelfPreview(
      [1],
      (id) => byId.get(id),
      "Sports",
      "Asia"
    );
    expect(yields).toBe(false);
    expect(
      collectRegionalShelfPreview(
        [1],
        (id) => byId.get(id),
        "Sports",
        "Asia",
        7
      ).length
    ).toBe(0);
  });

  it("North America counts the US-tagged channel", () => {
    expect(
      categoryYieldsRegionalShelfPreview(
        [1],
        (id) => byId.get(id),
        "Sports",
        "North America"
      )
    ).toBe(true);
  });
});