import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  path.join(process.cwd(), "src/hooks/use-live-discovery-epg.ts"),
  "utf8"
);

describe("useLiveDiscoveryEpg stable effect deps", () => {
  it("does not use inline empty array defaults for hook parameters", () => {
    expect(source).toContain("EMPTY_PRIORITY_STREAM_IDS");
    expect(source).toContain("EMPTY_TMDB_TRENDING");
    expect(source).not.toMatch(/priorityStreamIds\s*=\s*\[\]/);
    expect(source).not.toMatch(/tmdbTrending\s*=\s*\[\]/);
  });
});