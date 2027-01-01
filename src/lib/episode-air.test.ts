import { describe, expect, it } from "vitest";
import { isEpisodeAired } from "@/lib/episode-air";

describe("isEpisodeAired", () => {
  const now = new Date("2026-06-15T12:00:00.000Z");

  it("rejects empty, TBA, and future dates", () => {
    expect(isEpisodeAired(null, now)).toBe(false);
    expect(isEpisodeAired("", now)).toBe(false);
    expect(isEpisodeAired("TBA", now)).toBe(false);
    expect(isEpisodeAired("2027-01-01", now)).toBe(false);
  });

  it("accepts today and past ISO dates", () => {
    expect(isEpisodeAired("2026-06-15", now)).toBe(true);
    expect(isEpisodeAired("2024-01-14", now)).toBe(true);
  });
});