import { readFileSync } from "node:fs";
import path from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SourcesHomeLoadingShell } from "@/components/sources/SourcesHomeLoadingShell";
import {
  assertTvSourcesHomeServerHtml,
  resolveHomeRouteSurface,
} from "@/lib/home-route-surface";
import {
  isSamsungTvUserAgent,
  isTvClassUserAgent,
} from "@/lib/tv-user-agent";

const TIZEN_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";

const appPagePath = path.join(process.cwd(), "src/app/app/page.tsx");
const homeClientPath = path.join(process.cwd(), "src/app/app/HomePageClient.tsx");

describe("TV Sources home SSR (shift-left)", () => {
  it("classifies Samsung Tizen UA as TV living room for /app SSR", () => {
    expect(isTvClassUserAgent(TIZEN_UA)).toBe(true);
    expect(isSamsungTvUserAgent(TIZEN_UA)).toBe(true);
    expect(TIZEN_UA.toLowerCase()).toContain("tizen");
  });

  it("server /app route resolves Sources home from session + TV hints", () => {
    const pageSrc = readFileSync(appPagePath, "utf8");
    expect(pageSrc).toContain("resolveHomeRouteSurface");
    expect(pageSrc).toContain("tvLivingRoom");
    expect(pageSrc).toContain("sourcesHomeActive");
    expect(pageSrc).toContain("homeSurface");
    expect(
      resolveHomeRouteSurface({
        tvLivingRoom: true,
        sourcesHomeActive: true,
        hasSessionCreds: true,
      })
    ).toBe("tv-sources-home");
  });

  it("HomePageClient paints Sources home from server surface, not TvMainHub first", () => {
    const src = readFileSync(homeClientPath, "utf8");
    expect(src).toContain("homeSurface");
    expect(src).toContain('homeSurface === "tv-sources-home"');
    expect(src).toContain("<HomePageLight");
    expect(src).toContain("hasProvider");
    expect(src).not.toContain("serverCreds");
    expect(src).not.toMatch(
      /if\s*\(\s*tvSimple\s*\)\s*\{[\s\S]*?sourcesMode\s*&&\s*creds[\s\S]*?TvMainHub/
    );
    expect(src).toContain("HomePageLightDeferred");
    expect(src).toMatch(/import\s*\{\s*HomePageLight\s*\}/);
  });

  it("server preview renders Sources shelves without client credentials", () => {
    const pageSrc = readFileSync(appPagePath, "utf8");
    expect(pageSrc).toContain("SourcesHomeServerPreview");
    expect(pageSrc).not.toContain("serverCreds");
    const previewIdx = pageSrc.indexOf("<SourcesHomeServerPreview");
    const clientIdx = pageSrc.indexOf("<HomePageClient");
    expect(clientIdx).toBeGreaterThan(-1);
    expect(previewIdx).toBeGreaterThan(clientIdx);
  });

  it("hides server preview via sibling selector, not :has()", () => {
    const css = readFileSync(
      path.join(process.cwd(), "src/app/globals.css"),
      "utf8"
    );
    expect(css).toContain(
      "[data-sources-home-client-ready] ~ [data-sources-home-server-preview]"
    );
    expect(css).not.toContain(":has(");
  });

  it("Sources loading shell matches redesign markers, not legacy library home", () => {
    const html = renderToStaticMarkup(createElement(SourcesHomeLoadingShell));
    assertTvSourcesHomeServerHtml(html);
  });
});