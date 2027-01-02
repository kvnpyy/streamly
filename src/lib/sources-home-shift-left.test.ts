import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const home = readFileSync(
  path.join(process.cwd(), "src/components/sources/SourcesHomeDashboard.tsx"),
  "utf8"
);
const homeTail = readFileSync(
  path.join(process.cwd(), "src/components/sources/SourcesHomeDashboardTail.tsx"),
  "utf8"
);
const appPage = readFileSync(
  path.join(process.cwd(), "src/app/app/HomePageClient.tsx"),
  "utf8"
);
const homePage = readFileSync(
  path.join(process.cwd(), "src/app/app/page.tsx"),
  "utf8"
);
const scrollRestore = readFileSync(
  path.join(process.cwd(), "src/components/AppScrollRestore.tsx"),
  "utf8"
);
const noopBoot = readFileSync(
  path.join(process.cwd(), "public/ethereum-provider-noop.js"),
  "utf8"
);
const appLayout = readFileSync(
  path.join(process.cwd(), "src/app/app/layout.tsx"),
  "utf8"
);
const appShell = readFileSync(
  path.join(process.cwd(), "src/components/AppShell.tsx"),
  "utf8"
);

describe("Sources home round2 shift-left", () => {
  it("labels duplicate genre rows as Movies vs Shows", () => {
    expect(homeTail).toContain("${row.genre} Movies");
    expect(homeTail).toContain("${row.genre} Shows");
  });

  it("hides empty Live TV row instead of placeholder gap", () => {
    expect(homeTail).not.toContain("LiveTvHomePlaceholder");
    expect(homeTail).toContain("liveChannels.length > 0");
  });

  it("uses account vod resume keys for continue watching", () => {
    expect(home).toContain("vodResumeStorageKey(accountKey");
  });

  it("TV simple mode in Sources shows Sources home dashboard", () => {
    expect(appPage).toContain("homeSurface");
    expect(appPage).toContain("hasProvider");
    expect(appPage).not.toContain("serverCreds");
    expect(appPage).toContain("tv-sources-home");
    expect(appPage).toContain("showSourcesHome");
    expect(appPage).toContain("<HomePageLight");
    expect(appPage).toContain("return <TvMainHub />");
  });

  it("preloads hero only when signed-in Sources initial payload exists", () => {
    expect(homePage).toContain("const heroPreload = initial?.heroPreload");
    expect(homePage).toContain("heroPreload ?");
    expect(homePage).not.toMatch(/rel="preload"[\s\S]*loadSourcesHomeInitial/);
    expect(homePage).toContain("loadSourcesHomeInitial");
    expect(homePage).toContain("initial={initial}");
    expect(home).toContain("initial?: SourcesHomeInitialPayload");
    expect(home).toContain("syncServerPersonalPrefsResolved");
    expect(home).toContain("featuredIndex={initial?.heroSlideIndex}");
    expect(home).toContain("TrendingMoviesShelfPlaceholder");
    expect(home).toContain("CONTINUE_WATCHING_SECTION_MIN_H");
    expect(home).toContain("subscribeCloudPrefsReady");
    expect(home).toContain("seenSeriesImdb");
    expect(homePage).toContain("imageSrcSet");
    expect(scrollRestore).toContain("bootAppScrollRestore");
    expect(scrollRestore).not.toContain("useLayoutEffect");
    expect(noopBoot).not.toContain("streamly:scroll-map");
    expect(appLayout).toContain("AppScrollRestore");
  });

  it("hides community strip on Sources search", () => {
    expect(appShell).toContain('pathname === "/app/search"');
  });
});