import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  path.join(process.cwd(), "src/components/FavoritesSyncBootstrap.tsx"),
  "utf8"
);

describe("FavoritesSyncBootstrap shift-left", () => {
  it("does not mark cloud prefs ready from a session-loading effect", () => {
    expect(source).toContain("syncCloudPrefsSessionGate");
    expect(source).not.toMatch(
      /if\s*\(\s*!streamSignedIn\s*\|\|\s*!accountKey\s*\)\s*\{[\s\S]*?setCloudPrefsReady\(true\)/
    );
    expect(source).not.toContain("setCloudPrefsReady");
  });

  it("keeps useEffect count at or below pre-PR-52 regression", () => {
    const count = (source.match(/useEffect\(/g) ?? []).length;
    expect(count).toBeLessThanOrEqual(6);
  });
});