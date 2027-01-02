import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { catalogOnlyBrowseActive } from "@/lib/catalog-only-browse";

const appShell = readFileSync(
  path.join(process.cwd(), "src/components/AppShell.tsx"),
  "utf8"
);
const homeClient = readFileSync(
  path.join(process.cwd(), "src/app/app/HomePageClient.tsx"),
  "utf8"
);
const moviesClient = readFileSync(
  path.join(process.cwd(), "src/app/app/movies/MoviesPageClient.tsx"),
  "utf8"
);
const livePage = readFileSync(
  path.join(process.cwd(), "src/app/app/live/page.tsx"),
  "utf8"
);
const personalServer = readFileSync(
  path.join(process.cwd(), "src/lib/sources-home-personal-server.ts"),
  "utf8"
);

describe("catalog-only browse shift-left", () => {
  it("activates only for signed-in Sources mode without provider creds", () => {
    expect(
      catalogOnlyBrowseActive({
        accessReady: true,
        streamSignedIn: true,
        hasCreds: false,
        sourcesMode: true,
      })
    ).toBe(true);
    expect(
      catalogOnlyBrowseActive({
        accessReady: true,
        streamSignedIn: true,
        hasCreds: false,
        sourcesMode: false,
      })
    ).toBe(false);
    expect(
      catalogOnlyBrowseActive({
        accessReady: true,
        streamSignedIn: false,
        hasCreds: false,
        sourcesMode: true,
      })
    ).toBe(false);
  });

  it("AppShell routes no-creds users through resolveAppShellNoCredsGate", () => {
    expect(appShell).toContain("resolveAppShellNoCredsGate");
    expect(appShell).toContain("catalogOnlyBrowse");
  });

  it("Home and Movies render catalog UI without provider creds in Sources mode", () => {
    expect(homeClient).toContain("if (showSourcesHome) {");
    expect(homeClient).toMatch(
      /if \(!creds\)[\s\S]*showSourcesHome[\s\S]*SourcesHomeDashboardLazy/
    );
    expect(homeClient).not.toContain("sourcesMode && creds");
    expect(homeClient).not.toContain("showSourcesHome && creds");
    expect(moviesClient).toMatch(/if \(!creds\)[\s\S]*sourcesMode[\s\S]*SourcesCatalogBrowse/);
  });

  it("Live TV shows add-provider prompt instead of requiring creds", () => {
    expect(livePage).toContain("IptvProviderEmptyState");
    expect(livePage).toContain("catalogOnly");
    expect(livePage).not.toContain("useAuth((s) => s.creds)!");
  });

  it("server personal prefs loader does not throw without provider creds", () => {
    expect(personalServer).toMatch(/if \(!creds\) return \{ resolved: false \}/);
  });
});