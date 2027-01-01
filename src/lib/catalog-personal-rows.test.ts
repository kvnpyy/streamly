import { describe, expect, it } from "vitest";
import {
  catalogContinueCount,
  catalogContinueCountForKind,
  catalogMyListCount,
} from "@/lib/catalog-personal-rows";
const fixtureRecents = [
  {
    kind: "movie" as const,
    id: 501,
    name: "Audit Film Continue",
    icon: "/audit-fixtures/poster-03.png",
    lastAt: Date.now(),
    addedAt: Date.now(),
    meta: { imdbId: "tt0000003", catalogPlaybackStarted: Date.now() },
  },
];

describe("catalog personal rows", () => {
  it("counts My List movie and series favorites", () => {
    const n = catalogMyListCount([
      { kind: "movie", id: 1, name: "A", addedAt: 1 },
      { kind: "live", id: 2, name: "B", addedAt: 1 },
      { kind: "series", id: 3, name: "C", addedAt: 1 },
    ]);
    expect(n).toBe(2);
  });

  it("counts continue from CLS fixture recents", () => {
    const n = catalogContinueCount(
      fixtureRecents,
      { "mock-account:movie:501": 420 },
      "mock-account"
    );
    expect(n).toBeGreaterThan(0);
  });

  it("counts movie-only continue for movies browse", () => {
    const n = catalogContinueCountForKind(
      "movie",
      fixtureRecents,
      { "mock-account:movie:501": 420 },
      "mock-account"
    );
    expect(n).toBe(1);
  });
});