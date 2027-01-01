import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveHomeRouteSurface } from "@/lib/home-route-surface";

const homeClientPath = path.join(process.cwd(), "src/app/app/HomePageClient.tsx");
const appPagePath = path.join(process.cwd(), "src/app/app/page.tsx");

describe("Desktop/mobile Sources home first paint (shift-left)", () => {
  it("resolves sources-home for non-TV signed-in Sources users", () => {
    expect(
      resolveHomeRouteSurface({
        tvLivingRoom: false,
        sourcesHomeActive: true,
        hasSessionCreds: true,
      })
    ).toBe("sources-home");
  });

  it("skips HomeStaticShell deferral for Sources users on desktop", () => {
    const src = readFileSync(homeClientPath, "utf8");
    expect(src).toContain('homeSurface === "sources-home"');
    const afterTvSimple = src.split("return <TvMainHub />;")[1] ?? "";
    expect(afterTvSimple).toMatch(
      /if\s*\(\s*showSourcesHome\s*&&\s*\(hasProvider\s*\|\|\s*creds\)\)[\s\S]*?<HomePageLightLazy/
    );
    expect(
      afterTvSimple.indexOf("if (showSourcesHome && (hasProvider || creds))")
    ).toBeLessThan(afterTvSimple.indexOf("if (!creds)"));
  });

  it("server preview covers desktop Sources home", () => {
    const page = readFileSync(appPagePath, "utf8");
    expect(page).toContain('homeSurface === "sources-home"');
    expect(page).toContain("<SourcesHomeServerPreview");
    const clientIdx = page.indexOf("<HomePageClient");
    const previewIdx = page.indexOf("<SourcesHomeServerPreview");
    expect(previewIdx).toBeGreaterThan(clientIdx);
  });
});