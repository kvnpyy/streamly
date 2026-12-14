import { describe, expect, it } from "vitest";
import {
  mergeSyncedCategoryVisibility,
  planCategoryVisibilityPull,
  sanitizeSyncedCategoryVisibility,
  visibilityIdsEqual,
  MAX_SYNCED_CATEGORY_IDS,
  type LocalCategoryVisibility,
} from "./category-visibility-sync";

const none: LocalCategoryVisibility = {
  live: undefined,
  movies: undefined,
  series: undefined,
};

describe("sanitizeSyncedCategoryVisibility", () => {
  it("keeps valid lists, null and drops unknown kinds", () => {
    expect(
      sanitizeSyncedCategoryVisibility({
        live: ["1", 2, " 3 ", "1", "", null],
        movies: null,
        series: [],
        radio: ["9"],
      })
    ).toEqual({ live: ["1", "2", "3"], movies: null, series: null });
  });

  it("returns nothing for junk", () => {
    expect(sanitizeSyncedCategoryVisibility(undefined)).toEqual({});
    expect(sanitizeSyncedCategoryVisibility("x")).toEqual({});
    expect(sanitizeSyncedCategoryVisibility([1])).toEqual({});
    expect(sanitizeSyncedCategoryVisibility({ live: "1" })).toEqual({});
  });

  it("handles a 313-category list unchanged and caps abuse", () => {
    const ids = Array.from({ length: 313 }, (_, i) => String(1000 + i));
    expect(sanitizeSyncedCategoryVisibility({ live: ids }).live).toEqual(ids);
    const huge = Array.from({ length: MAX_SYNCED_CATEGORY_IDS + 50 }, (_, i) =>
      String(i)
    );
    expect(sanitizeSyncedCategoryVisibility({ live: huge }).live).toHaveLength(
      MAX_SYNCED_CATEGORY_IDS
    );
  });

  it("drops over-long ids", () => {
    expect(
      sanitizeSyncedCategoryVisibility({ live: ["a".repeat(200), "5"] }).live
    ).toEqual(["5"]);
  });
});

describe("mergeSyncedCategoryVisibility", () => {
  it("only changes the kinds sent", () => {
    expect(
      mergeSyncedCategoryVisibility(
        { live: ["1"], movies: ["2"] },
        { movies: null, series: ["3"] }
      )
    ).toEqual({ live: ["1"], movies: null, series: ["3"] });
  });
});

describe("visibilityIdsEqual", () => {
  it("treats undefined, null and empty alike, ignores order", () => {
    expect(visibilityIdsEqual(undefined, null)).toBe(true);
    expect(visibilityIdsEqual([], undefined)).toBe(true);
    expect(visibilityIdsEqual(["1", "2"], ["2", "1"])).toBe(true);
    expect(visibilityIdsEqual(["1"], ["1", "2"])).toBe(false);
    expect(visibilityIdsEqual(["1"], undefined)).toBe(false);
  });
});

describe("planCategoryVisibilityPull", () => {
  it("server value wins over a different local value", () => {
    const plan = planCategoryVisibilityPull(
      { ...none, live: ["1", "2"] },
      { live: ["5"] }
    );
    expect(plan.apply).toEqual({ live: ["5"] });
    expect(plan.push).toEqual({});
  });

  it("server 'show all' (null) clears a local filter", () => {
    const plan = planCategoryVisibilityPull(
      { ...none, movies: ["4"] },
      { movies: null }
    );
    expect(plan.apply).toEqual({ movies: undefined });
    expect(plan.push).toEqual({});
  });

  it("migrates a local filter up when the server has none", () => {
    const plan = planCategoryVisibilityPull({ ...none, series: ["7", "8"] }, {});
    expect(plan.apply).toEqual({});
    expect(plan.push).toEqual({ series: ["7", "8"] });
  });

  it("a new device with nothing local takes the server value and pushes nothing", () => {
    const plan = planCategoryVisibilityPull(none, { live: ["1"], movies: ["2"] });
    expect(plan.apply).toEqual({ live: ["1"], movies: ["2"] });
    expect(plan.push).toEqual({});
  });

  it("does nothing when both sides agree or both are empty", () => {
    expect(
      planCategoryVisibilityPull({ ...none, live: ["1", "2"] }, { live: ["2", "1"] })
    ).toEqual({ apply: {}, push: {} });
    expect(planCategoryVisibilityPull(none, {})).toEqual({ apply: {}, push: {} });
    expect(planCategoryVisibilityPull(none, { live: null })).toEqual({
      apply: {},
      push: {},
    });
  });

  it("keeps and pushes an unsent local edit instead of the server value", () => {
    const plan = planCategoryVisibilityPull(
      { ...none, live: ["1"] },
      { live: ["9"], movies: ["2"] },
      new Set(["live"])
    );
    expect(plan.apply).toEqual({ movies: ["2"] });
    expect(plan.push).toEqual({ live: ["1"] });
  });

  it("an unsent 'show all' is pushed as null", () => {
    const plan = planCategoryVisibilityPull(none, { live: ["9"] }, new Set(["live"]));
    expect(plan.apply).toEqual({});
    expect(plan.push).toEqual({ live: null });
  });

  it("handles 313 categories", () => {
    const ids = Array.from({ length: 313 }, (_, i) => String(i));
    const half = ids.slice(0, 150);
    const plan = planCategoryVisibilityPull({ ...none, live: ids }, { live: half });
    expect(plan.apply.live).toEqual(half);
  });
});
