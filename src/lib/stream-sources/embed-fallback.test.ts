import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  BRAVE_MOBILE_HINT,
  EMBED_STALL_TIMEOUT_MS,
  RELAXED_EMBED_SANDBOX,
  detectBraveMobile,
  embedFrameAttrs,
  embedStallOverlayVisible,
  embedTestPanelVisible,
  embedTestRequested,
  openEmbedTopLevel,
} from "./embed-fallback";

const surface = fs.readFileSync(
  path.resolve(__dirname, "../../components/player/PlayerEmbedSurface.tsx"),
  "utf8"
);

describe("embed stall overlay", () => {
  it("waits about 12 seconds after the iframe loads", () => {
    expect(EMBED_STALL_TIMEOUT_MS).toBe(12_000);
    expect(surface).toMatch(/onLoad=\{\(\) => \{\s*setLoadedSrc\(src\);\s*armStallTimer\(\);/);
  });

  it("shows when the iframe loaded and no progress message arrived", () => {
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: false,
        stallElapsed: true,
        mixedBlocked: false,
      })
    ).toBe(true);
  });

  it("stays hidden after a progress message", () => {
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: true,
        stallElapsed: true,
        mixedBlocked: false,
      })
    ).toBe(false);
  });

  it("stays hidden before the iframe loads or before the wait ends", () => {
    expect(
      embedStallOverlayVisible({
        loaded: false,
        progressed: false,
        stallElapsed: true,
        mixedBlocked: false,
      })
    ).toBe(false);
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: false,
        stallElapsed: false,
        mixedBlocked: false,
      })
    ).toBe(false);
  });

  it("renders the overlay with Open player and Back", () => {
    expect(surface).toContain("data-embed-stall=");
    expect(surface).toContain("Having trouble? Open player");
    expect(surface).toMatch(/progressed: progressedSrc === src/);
    expect(surface).toMatch(/setProgressedSrc\(src\)/);
  });
});

describe("watch state comes only from real progress", () => {
  it("does not report the embed as started on iframe load", () => {
    const onLoad = /onLoad=\{\(\) => \{([\s\S]*?)\}\}/.exec(surface)?.[1] ?? "";
    expect(onLoad).not.toContain("onEmbedStarted");
  });
});

describe("Brave on mobile", () => {
  const braveNav = (result: boolean) => ({
    brave: { isBrave: vi.fn(async () => result) },
  });

  it("detects Brave on a mobile browser", async () => {
    await expect(detectBraveMobile(braveNav(true) as never, () => true)).resolves.toBe(true);
  });

  it("ignores Brave on desktop", async () => {
    await expect(detectBraveMobile(braveNav(true) as never, () => false)).resolves.toBe(false);
  });

  it("ignores non-Brave mobile browsers and missing brave API", async () => {
    await expect(detectBraveMobile(braveNav(false) as never, () => true)).resolves.toBe(false);
    await expect(detectBraveMobile({} as never, () => true)).resolves.toBe(false);
  });

  it("shows Open player and the hint right away for Brave mobile", () => {
    expect(surface).toMatch(/\{braveMobile \? \([\s\S]*?data-embed-open-player="brave"[\s\S]*?Open player/);
    expect(surface).toContain("{BRAVE_MOBILE_HINT}");
    expect(BRAVE_MOBILE_HINT).toBe(
      "Brave on iPhone can block embedded players. Tap Open player to watch."
    );
    expect(surface).toContain("void detectBraveMobile().then");
  });

  it("detects Brave without effect hooks", () => {
    expect(surface).not.toMatch(/\buse(Layout)?Effect\b/);
  });
});

describe("admin embed test variants", () => {
  it("reads the embedTest=1 flag", () => {
    expect(embedTestRequested("?embedTest=1")).toBe(true);
    expect(embedTestRequested("?embedTest=0")).toBe(false);
    expect(embedTestRequested("")).toBe(false);
  });

  it("shows the panel only for an admin who asked for it", () => {
    expect(embedTestPanelVisible({ requested: true, isAdmin: true })).toBe(true);
    expect(embedTestPanelVisible({ requested: true, isAdmin: false })).toBe(false);
    expect(embedTestPanelVisible({ requested: false, isAdmin: true })).toBe(false);
  });

  it("variant A removes the sandbox and variant B relaxes it", () => {
    expect(embedFrameAttrs("default")).toEqual({
      sandbox: "allow-scripts allow-same-origin allow-presentation",
      referrerPolicy: "no-referrer",
    });
    expect(embedFrameAttrs("no-sandbox").sandbox).toBeUndefined();
    expect(embedFrameAttrs("relaxed-sandbox")).toEqual({
      sandbox: RELAXED_EMBED_SANDBOX,
      referrerPolicy: "strict-origin-when-cross-origin",
    });
    for (const token of [
      "allow-storage-access-by-user-activation",
      "allow-popups",
      "allow-popups-to-escape-sandbox",
      "allow-forms",
    ]) {
      expect(RELAXED_EMBED_SANDBOX.split(" ")).toContain(token);
    }
  });
});

describe("top-level open", () => {
  function fakeWindow(popup: object | null) {
    const clicks: Array<{ href: string; referrerPolicy: string; target: string }> = [];
    const assigned: string[] = [];
    const win = {
      open: vi.fn(() => popup),
      location: { assign: (u: string) => assigned.push(u) },
      document: {},
    };
    return { win, clicks, assigned };
  }

  it("falls back to same-window navigation when the popup is blocked", () => {
    const { win, assigned } = fakeWindow(null);
    const result = openEmbedTopLevel("https://embed.example/x", win as never);
    expect(result).toBe("same-window");
    expect(assigned).toEqual(["https://embed.example/x"]);
  });

  it("opens a new tab with no opener and no referrer", () => {
    const created: Array<Record<string, unknown>> = [];
    const popup = {
      opener: {},
      document: {
        createElement: () => {
          const el: Record<string, unknown> = { click: () => created.push(el) };
          return el;
        },
        body: { appendChild: () => {} },
      },
    };
    const { win, assigned } = fakeWindow(popup);
    const result = openEmbedTopLevel("https://embed.example/x", win as never);
    expect(result).toBe("tab");
    expect(popup.opener).toBeNull();
    expect(created[0]).toMatchObject({
      href: "https://embed.example/x",
      referrerPolicy: "no-referrer",
      rel: "noopener",
    });
    expect(assigned).toEqual([]);
  });
});
