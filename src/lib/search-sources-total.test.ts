import { describe, expect, it } from "vitest";
import { searchResultsTotal } from "@/lib/search-sources-total";

describe("searchResultsTotal", () => {
  it("includes catalog movie and series hits in Sources mode", () => {
    const total = searchResultsTotal({
      sourcesMode: true,
      onAirCount: 0,
      live: 0,
      vod: 0,
      series: 0,
      catalogMovies: 12,
      catalogSeries: 3,
    });
    expect(total).toBe(15);
  });

  it("ignores catalog counts when Sources mode is off", () => {
    expect(
      searchResultsTotal({
        sourcesMode: false,
        onAirCount: 1,
        live: 2,
        vod: 3,
        series: 4,
        catalogMovies: 99,
        catalogSeries: 99,
      })
    ).toBe(10);
  });
});