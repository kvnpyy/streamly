import { describe, expect, it } from "vitest";
import { pickCinemetaSearchHit } from "@/lib/vod-metadata/match-id";

describe("pickCinemetaSearchHit", () => {
  it("prefers the matching release year", () => {
    const hit = pickCinemetaSearchHit("The Office", "2005", [
      { id: "tt0290978", type: "series", name: "The Office", year: "2001" },
      { id: "tt0386676", type: "series", name: "The Office", year: "2005" },
    ]);
    expect(hit?.id).toBe("tt0386676");
  });
});