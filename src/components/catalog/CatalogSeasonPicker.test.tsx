import { describe, expect, it } from "vitest";

describe("CatalogSeasonPicker", () => {
  it("is imported for series sources detail season tabs", async () => {
    const mod = await import("./CatalogSeasonPicker");
    expect(mod.CatalogSeasonPicker).toBeTypeOf("function");
  });
});