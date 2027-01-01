import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  EMBED_STALL_TIMEOUT_MS,
  EMBED_STALL_TITLE,
  RELAXED_EMBED_SANDBOX,
  embedFrameAttrs,
  embedStallOverlayVisible,
  embedStallShouldAutoRetry,
  embedTestPanelVisible,
  embedTestRequested,
  selectEmbedFrameSrc,
} from "./embed-fallback";

const surface = fs.readFileSync(
  path.resolve(__dirname, "../../components/player/PlayerEmbedSurface.tsx"),
  "utf8"
);

const fallbackSrc = fs.readFileSync(
  path.resolve(__dirname, "embed-fallback.ts"),
  "utf8"
);

describe("embed stall overlay", () => {
  it("waits about 12 seconds after the iframe loads", () => {
    expect(EMBED_STALL_TIMEOUT_MS).toBe(12_000);
    expect(surface).toMatch(/onLoad=\{\(\) => \{\s*setLoadedSrc\(src\);\s*armStallTimer\(\);/);
  });

  it("auto-retries once before showing the overlay", () => {
    expect(
      embedStallShouldAutoRetry({
        stallElapsed: true,
        progressed: false,
        stallRetryCount: 0,
      })
    ).toBe(true);
    expect(
      embedStallShouldAutoRetry({
        stallElapsed: true,
        progressed: false,
        stallRetryCount: 1,
      })
    ).toBe(false);
    expect(surface).toContain("embedRetryNonce");
    expect(surface).not.toContain("data-embed-open-player");
  });

  it("shows when the iframe loaded, retry was attempted, and no progress arrived", () => {
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: false,
        stallElapsed: true,
        mixedBlocked: false,
        stallRetryCount: 1,
      })
    ).toBe(true);
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: false,
        stallElapsed: true,
        mixedBlocked: false,
        stallRetryCount: 0,
      })
    ).toBe(false);
  });

  it("stays hidden after a progress message", () => {
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: true,
        stallElapsed: true,
        mixedBlocked: false,
        stallRetryCount: 2,
      })
    ).toBe(false);
  });

  it("renders Retry, optional Try another source, and Back", () => {
    expect(surface).toContain("data-embed-stall=");
    expect(surface).toContain("{EMBED_STALL_TITLE}");
    expect(EMBED_STALL_TITLE).toBe("Playback is taking longer than expected");
    expect(surface).toContain("data-embed-stall-retry=");
    expect(surface).toContain("data-embed-stall-next-source=");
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

describe("same-site embed proxy selection", () => {
  it("selects proxySrc for Safari mobile in default variant", () => {
    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed.example.test/embed/movie/550",
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "default",
      })
    ).toEqual({
      src: "/api/sources/embed-proxy/tok/embed/movie/550",
      usingProxy: true,
    });
  });

  it("keeps direct src for admin sandbox variants", () => {
    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed.example.test/embed/movie/550",
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "no-sandbox",
      })
    ).toEqual({
      src: "https://embed.example.test/embed/movie/550",
      usingProxy: false,
    });
  });
});

describe("no top-level escape helpers", () => {
  it("does not export openEmbedTopLevel or Brave setup copy", () => {
    expect(fallbackSrc).not.toContain("openEmbedTopLevel");
    expect(fallbackSrc).not.toContain("openEmbedSameTab");
    expect(fallbackSrc).not.toContain("BRAVE_SETUP");
    expect(fallbackSrc).not.toContain("BRAVE_MOBILE_HINT");
    expect(surface).not.toContain("openEmbedTopLevel");
    expect(surface).not.toContain("data-embed-brave-sheet");
    expect(surface).not.toContain("Variant C");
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

  it("variant A removes the sandbox and variant B relaxes referrer only", () => {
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
      "allow-popups",
      "allow-popups-to-escape-sandbox",
      "allow-forms",
      "allow-top-navigation",
    ]) {
      expect(RELAXED_EMBED_SANDBOX.split(" ")).not.toContain(token);
    }
  });

  it("does not use effect hooks in PlayerEmbedSurface", () => {
    expect(surface).not.toMatch(/\buse(Layout)?Effect\b/);
  });
});