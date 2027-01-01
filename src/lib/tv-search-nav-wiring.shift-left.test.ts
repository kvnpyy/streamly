import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

describe("TV search nav wiring", () => {
  it("connects living-room spatial shell, chrome bar, and route return focus", () => {
    const appShell = readFileSync(
      path.join(process.cwd(), "src/components/AppShell.tsx"),
      "utf8"
    );
    const subNav = readFileSync(
      path.join(process.cwd(), "src/components/tv/TvSubNav.tsx"),
      "utf8"
    );
    const sourcesHome = readFileSync(
      path.join(process.cwd(), "src/components/sources/SourcesHomeDashboard.tsx"),
      "utf8"
    );
    const hub = readFileSync(
      path.join(process.cwd(), "src/components/tv/TvMainHub.tsx"),
      "utf8"
    );
    expect(appShell).toContain("TvLivingRoomSpatialShell");
    expect(appShell).toContain("data-tv-content-root");
    expect(subNav).toContain("data-tv-chrome-bar");
    expect(subNav).toContain("syncTvSearchNavPath");
    expect(sourcesHome).toContain("useLivingRoomHomeLayout");
    expect(sourcesHome).toMatch(/livingRoomHome\s*\?\s*<SourcesTvHomeChrome/);
    expect(hub).toContain("data-tv-nav-search");
    const focusRoot = readFileSync(
      path.join(process.cwd(), "src/components/tv/TvFocusRoot.tsx"),
      "utf8"
    );
    expect(focusRoot).toContain("pickTvLivingRoomAutofocusTarget");
    expect(sourcesHome).toContain("handleTvContentCatalogKeyDown");
    expect(hub).toContain("handleTvFreeGridKeyDown");
  });
});