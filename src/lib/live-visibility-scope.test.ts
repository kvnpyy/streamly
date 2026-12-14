import { describe, expect, it } from "vitest";
import {
  encodeLiveVisibilityParam,
  filterByVisibleCategory,
  liveVisibilityKey,
  MAX_LIVE_VISIBILITY_IDS,
  parseLiveVisibilityParam,
} from "@/lib/live-visibility-scope";

describe("live visibility param", () => {
  it("encodes picks as one comma list and drops blanks and duplicates", () => {
    expect(encodeLiveVisibilityParam(["10", " 20 ", "10", ""])).toBe("10,20");
  });

  it("sends nothing when there is no filter", () => {
    expect(encodeLiveVisibilityParam(undefined)).toBeUndefined();
    expect(encodeLiveVisibilityParam([])).toBeUndefined();
  });

  it("sends nothing when the list is too long for a URL", () => {
    const ids = Array.from({ length: MAX_LIVE_VISIBILITY_IDS + 1 }, (_, i) =>
      String(i + 1)
    );
    expect(encodeLiveVisibilityParam(ids)).toBeUndefined();
  });

  it("parses back into a set, and empty means no filter", () => {
    expect([...(parseLiveVisibilityParam("10, 20,,30") ?? [])]).toEqual([
      "10",
      "20",
      "30",
    ]);
    expect(parseLiveVisibilityParam("")).toBeUndefined();
    expect(parseLiveVisibilityParam(null)).toBeUndefined();
    expect(parseLiveVisibilityParam(" , ")).toBeUndefined();
  });

  it("gives the same query key for the same picks in any order, and a new one when they change", () => {
    expect(liveVisibilityKey(["1", "2"])).toBe(liveVisibilityKey(["2", "1"]));
    expect(liveVisibilityKey(["1", "2"])).not.toBe(liveVisibilityKey(["1", "3"]));
    expect(liveVisibilityKey(undefined)).toBe("");
  });

  it("filters rows by category and keeps everything without a filter", () => {
    const rows = [
      { category_id: "10" },
      { category_id: 20 },
      { category_id: "30" },
    ];
    expect(filterByVisibleCategory(rows, new Set(["10", "20"]))).toHaveLength(2);
    expect(filterByVisibleCategory(rows, undefined)).toBe(rows);
  });
});
