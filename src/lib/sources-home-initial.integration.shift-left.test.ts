import { describe, expect, it, vi } from "vitest";
import { encodeSessionCookiePayload } from "@/lib/auth-session-cookie";

const MOCK_CREDS = {
  server: "http://mock-panel.local",
  username: "demo",
  password: "demo",
};

vi.mock("server-only", () => ({}));

vi.mock("@/auth", () => ({
  auth: vi.fn(async () => ({ user: { id: "round2-user" } })),
}));

vi.mock("@/lib/stream-sources/grants", () => ({
  resolveCanUseStreamSources: vi.fn(async () => true),
}));

vi.mock("@/lib/stream-sources/mode", () => ({
  resolveSourcesModeActive: vi.fn(async () => true),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn(async () => ({
    get: (name: string) =>
      name === "iptv-auth-sess"
        ? { value: encodeSessionCookiePayload(MOCK_CREDS) }
        : undefined,
  })),
}));

vi.mock("@/lib/stream-sources/catalog-browse", () => ({
  buildCatalogSourcesShelves: vi.fn(async () => ({
    trending: [
      {
        imdbId: "tt0000001",
        title: "Neon Harbor",
        year: "2024",
        poster: "/audit-fixtures/poster-01.png",
        rating: "8.0",
      },
    ],
    top: [],
    genreShelves: [],
  })),
}));

vi.mock("@/db", () => ({
  getDb: vi.fn(() => ({
    select: () => ({
      from: () => ({
        where: () => ({
          limit: () => Promise.resolve([]),
        }),
      }),
    }),
  })),
}));

describe("Sources home server initial (signed-in + provider cookie)", () => {
  it("loads home initial without pulling client stores", async () => {
    const { loadSourcesHomeInitial } = await import("@/lib/sources-home-initial");
    const initial = await loadSourcesHomeInitial();
    expect(initial).not.toBeNull();
    expect(initial?.personal.resolved).toBe(true);
    expect(initial?.movieShelves.trending.length).toBeGreaterThan(0);
  });
});