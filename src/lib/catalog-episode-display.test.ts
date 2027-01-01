import { describe, expect, it } from "vitest";
import {
  catalogEpisodeDateShowsIsoT,
  formatCatalogEpisodeAirDate,
} from "@/lib/catalog-episode-display";

describe("formatCatalogEpisodeAirDate", () => {
  it("never leaves a raw ISO T in the formatted label", () => {
    const formatted = formatCatalogEpisodeAirDate("2008-01-21T05:00:00.000Z");
    expect(formatted).toBeTruthy();
    expect(catalogEpisodeDateShowsIsoT(formatted)).toBe(false);
  });
});