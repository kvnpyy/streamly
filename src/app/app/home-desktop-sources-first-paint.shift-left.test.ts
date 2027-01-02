import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveHomeRouteSurface } from "@/lib/home-route-surface";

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

  it("server preview covers desktop Sources home", () => {
    const page = readFileSync(appPagePath, "utf8");
    expect(page).toContain('homeSurface === "sources-home"');
    expect(page).toContain("<SourcesHomeServerPreview");
    const clientIdx = page.indexOf("<HomePageClient");
    const previewIdx = page.indexOf("<SourcesHomeServerPreview");
    expect(previewIdx).toBeGreaterThan(clientIdx);
  });
});