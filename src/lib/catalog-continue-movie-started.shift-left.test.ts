import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const home = readFileSync(
  path.join(process.cwd(), "src/components/sources/SourcesHomeDashboard.tsx"),
  "utf8"
);
const recent = readFileSync(
  path.join(process.cwd(), "src/lib/catalog-sources-playback-recent.ts"),
  "utf8"
);

describe("continue watching movie at play start", () => {
  it("marks catalog playback started in recents meta", () => {
    expect(recent).toContain("catalogPlaybackStarted: 1");
  });

  it("shows movies with playback started before 15s resume threshold", () => {
    expect(home).toContain("catalogPlaybackStarted");
    expect(home).toMatch(/!started && sec < CONTINUE_PROGRESS_MIN_SEC/);
  });
});