import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SourcesHomeServerPreview } from "@/components/sources/SourcesHomeServerPreview";
import type { SourcesHomeInitialPayload } from "@/lib/sources-home-initial";
import { assertTvSourcesHomeServerHtml } from "@/lib/home-route-surface";

const SECRET_USER = "shiftleft-iptv-user-do-not-leak";
const SECRET_PASS = "shiftleft-iptv-pass-do-not-leak";

const appPagePath = path.join(process.cwd(), "src/app/app/page.tsx");
const homeClientPath = path.join(process.cwd(), "src/app/app/HomePageClient.tsx");

const mockInitial: SourcesHomeInitialPayload = {
  movieShelves: {
    trending: [
      {
        imdbId: "tt0000001",
        title: "Fixture Film",
        year: "2024",
        poster: "/audit-fixtures/poster-01.png",
        rating: "8.0",
      },
    ],
    top: [],
    genreShelves: [],
  },
  seriesShelves: {
    trending: [],
    top: [],
    genreShelves: [],
  },
  personal: { resolved: true, favorites: [], recents: [], vodResumeSec: {}, hasContinueRow: false, hasContinueMovieRow: false, hasMyListRow: false },
  heroSlideIndex: 0,
};

describe("/app home must not serialize provider secrets (shift-left)", () => {
  it("does not pass IPTV credentials into client home props", () => {
    const pageSrc = readFileSync(appPagePath, "utf8");
    const clientSrc = readFileSync(homeClientPath, "utf8");
    expect(pageSrc).toContain("hasProvider");
    expect(pageSrc).not.toContain("serverCreds");
    expect(clientSrc).not.toContain("serverCreds");
    expect(clientSrc).toContain("hasProvider");
  });

  it("server Sources preview HTML has redesign markers and no provider login fields", () => {
    const html = renderToStaticMarkup(
      createElement(SourcesHomeServerPreview, { initial: mockInitial })
    );
    assertTvSourcesHomeServerHtml(html);
    expect(html).not.toContain(SECRET_USER);
    expect(html).not.toContain(SECRET_PASS);
    expect(html).not.toContain(`"password"`);
    expect(html).not.toContain(`"username":"${SECRET_USER}"`);
  });

  it("home route does not use :has() to hide the server preview", () => {
    const css = readFileSync(
      path.join(process.cwd(), "src/app/globals.css"),
      "utf8"
    );
    expect(css).not.toContain(":has(");
    expect(css).toContain("~ [data-sources-home-server-preview]");
  });

  it("TV Sources client path waits for /api/iptv/session creds, not server props", () => {
    const clientSrc = readFileSync(homeClientPath, "utf8");
    expect(clientSrc).toMatch(/if\s*\(!creds\)\s*\{\s*return null/);
    expect(clientSrc).not.toMatch(/storeCreds\s*\?\?\s*serverCreds/);
  });
});