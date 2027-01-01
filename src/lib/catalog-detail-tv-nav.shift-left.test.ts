import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const layout = readFileSync(
  path.join(process.cwd(), "src/components/sources/CatalogImdbDetailLayout.tsx"),
  "utf8"
);
const episodes = readFileSync(
  path.join(
    process.cwd(),
    "src/components/sources/CatalogSourcesEpisodeList.tsx"
  ),
  "utf8"
);
const shell = readFileSync(
  path.join(process.cwd(), "src/components/AppShell.tsx"),
  "utf8"
);

describe("catalog detail TV nav shift-left", () => {
  it("orders hero actions, seasons, episodes, cast, then similar", () => {
    expect(layout).toContain("data-catalog-detail-actions");
    expect(layout).toContain("data-tv-shelf-row");
    const epIdx = layout.indexOf("{episodes}");
    const castIdx = layout.indexOf("data-catalog-cast-row");
    expect(epIdx).toBeGreaterThan(0);
    expect(castIdx).toBeGreaterThan(epIdx);
    expect(layout).toContain("<CatalogSimilarImdbShelf");
  });

  it("puts each episode on its own TV shelf row", () => {
    expect(episodes).toContain("data-catalog-season-row");
    expect(episodes).toContain('data-tv-shelf-row');
    expect(episodes).toContain("data-catalog-episode-row");
  });

  it("scrolls content below pinned top bar region", () => {
    expect(shell).toContain("data-app-scroll-region");
    expect(shell).toContain("<TopBar pinned />");
  });
});