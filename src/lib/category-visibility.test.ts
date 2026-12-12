import { describe, expect, it } from "vitest";
import type { Category } from "@/lib/xtream-types";
import {
  applyBulkCategorySelection,
  commitCategorySelection,
  effectiveCategorySelection,
  filterCategoriesBySearch,
  toggleCategorySelection,
  filterCategoriesByVisibility,
  getVisibleCategoryIds,
  normalizeVisibleCategoryIds,
} from "@/lib/category-visibility";

const cats: Category[] = [
  { category_id: "1", category_name: "News", parent_id: 0 },
  { category_id: "2", category_name: "Sports", parent_id: 0 },
  { category_id: "3", category_name: "Movies", parent_id: 0 },
];

describe("normalizeVisibleCategoryIds", () => {
  it("treats empty as show-all", () => {
    expect(normalizeVisibleCategoryIds(undefined)).toBeUndefined();
    expect(normalizeVisibleCategoryIds([])).toBeUndefined();
    expect(normalizeVisibleCategoryIds(null)).toBeUndefined();
  });

  it("dedupes and stringifies", () => {
    expect(normalizeVisibleCategoryIds(["2", 2, "1", ""])).toEqual(["2", "1"]);
  });
});

describe("filterCategoriesByVisibility", () => {
  it("returns all when no filter", () => {
    expect(filterCategoriesByVisibility(cats, undefined)).toEqual(cats);
    expect(filterCategoriesByVisibility(cats, [])).toEqual(cats);
  });

  it("keeps only selected ids in original order", () => {
    expect(
      filterCategoriesByVisibility(cats, ["3", "1"]).map((c) => c.category_id)
    ).toEqual(["1", "3"]);
  });
});

describe("getVisibleCategoryIds", () => {
  it("reads the matching browse pref", () => {
    expect(
      getVisibleCategoryIds(
        { moviesVisibleCategoryIds: ["10", "20"] },
        "movies"
      )
    ).toEqual(["10", "20"]);
    expect(getVisibleCategoryIds({ liveVisibleCategoryIds: [] }, "live")).toBeUndefined();
  });
});


describe("filterCategoriesBySearch", () => {
  const list: Category[] = [
    { category_id: "1", category_name: "4K UHD", parent_id: 0 },
    { category_id: "2", category_name: "|EU| DAZN LA LIGA", parent_id: 0 },
    { category_id: "3", category_name: "PH | Philippines", parent_id: 0 },
    { category_id: "4", category_name: "ARM: ARMENİA", parent_id: 0 },
    { category_id: "5", category_name: "AR| BEIN SPORTS ASIA", parent_id: 0 },
  ];
  it("returns everything for an empty or blank query", () => {
    expect(filterCategoriesBySearch(list, "")).toBe(list);
    expect(filterCategoriesBySearch(list, "   ")).toBe(list);
    expect(filterCategoriesBySearch(list, "| |")).toBe(list);
  });
  it("matches case-insensitively and ignores symbols", () => {
    expect(filterCategoriesBySearch(list, "philip").map((c) => c.category_id)).toEqual(["3"]);
    expect(filterCategoriesBySearch(list, "eu dazn").map((c) => c.category_id)).toEqual(["2"]);
    expect(filterCategoriesBySearch(list, "|EU|").map((c) => c.category_id)).toEqual(["2"]);
    expect(filterCategoriesBySearch(list, "4k").map((c) => c.category_id)).toEqual(["1"]);
  });
  it("matches words in any order and folds accents", () => {
    expect(filterCategoriesBySearch(list, "liga dazn").map((c) => c.category_id)).toEqual(["2"]);
    expect(filterCategoriesBySearch(list, "armenia").map((c) => c.category_id)).toEqual(["4"]);
  });
  it("returns nothing when no category matches", () => {
    expect(filterCategoriesBySearch(list, "zzz")).toEqual([]);
  });
});

describe("category selection helpers", () => {
  const all = ["1", "2", "3", "4"];
  it("shows everything checked when there is no filter", () => {
    expect([...effectiveCategorySelection(all, undefined, false)]).toEqual(all);
    expect([...effectiveCategorySelection(all, [], false)]).toEqual(all);
  });
  it("shows an empty draft after Clear all", () => {
    expect(effectiveCategorySelection(all, undefined, true).size).toBe(0);
  });
  it("a saved filter wins over the draft flag", () => {
    expect([...effectiveCategorySelection(all, ["2"], true)]).toEqual(["2"]);
  });

  it("clear all on the whole list keeps nothing saved but marks the draft", () => {
    const sel = applyBulkCategorySelection(new Set(all), all, "clear");
    expect(commitCategorySelection(all, sel)).toEqual({ ids: undefined, cleared: true });
  });
  it("select all on the whole list means no filter", () => {
    const sel = applyBulkCategorySelection(new Set(), all, "select");
    expect(commitCategorySelection(all, sel)).toEqual({ ids: undefined, cleared: false });
  });
  it("search + select all keeps only the matches (from a cleared draft)", () => {
    const sel = applyBulkCategorySelection(new Set(), ["2", "3"], "select");
    expect(commitCategorySelection(all, sel)).toEqual({ ids: ["2", "3"], cleared: false });
  });
  it("search + clear all removes only the matches", () => {
    const sel = applyBulkCategorySelection(new Set(all), ["2", "3"], "clear");
    expect(commitCategorySelection(all, sel)).toEqual({ ids: ["1", "4"], cleared: false });
  });
  it("select on matches adds to what was already selected, in list order", () => {
    const base = new Set(["4", "1"]);
    const sel = applyBulkCategorySelection(base, ["3"], "select");
    expect(commitCategorySelection(all, sel).ids).toEqual(["1", "3", "4"]);
  });
  it("keeps selected ids that are not in the current list", () => {
    const sel = new Set(["2", "gone"]);
    expect(commitCategorySelection(all, sel).ids).toEqual(["2", "gone"]);
  });
  it("toggle flips one id", () => {
    expect([...toggleCategorySelection(new Set(["1"]), "2")]).toEqual(["1", "2"]);
    expect([...toggleCategorySelection(new Set(["1", "2"]), "1")]).toEqual(["2"]);
  });
  it("first pick after Clear all selects just that one", () => {
    const start = effectiveCategorySelection(all, undefined, true);
    const sel = toggleCategorySelection(start, "3");
    expect(commitCategorySelection(all, sel)).toEqual({ ids: ["3"], cleared: false });
  });
  it("unchecking one row from show-all saves everything but that row", () => {
    const start = effectiveCategorySelection(all, undefined, false);
    const sel = toggleCategorySelection(start, "3");
    expect(commitCategorySelection(all, sel).ids).toEqual(["1", "2", "4"]);
  });
});

