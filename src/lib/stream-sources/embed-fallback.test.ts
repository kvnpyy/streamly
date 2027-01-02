import { describe, expect, it } from "vitest";
import {
  EMBED_STALL_TIMEOUT_MS,
  RELAXED_EMBED_SANDBOX,
  embedFrameAttrs,
  embedStallOverlayVisible,
  embedStallShouldAutoRetry,
  embedTestPanelVisible,
  embedTestRequested,
  selectEmbedFrameSrc,
} from "./embed-fallback";

describe("embed stall helpers", () => {
  it("waits about 12 seconds before acting", () => {
    expect(EMBED_STALL_TIMEOUT_MS).toBe(12_000);
  });

  it("auto-retries once before the overlay", () => {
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
  });

  it("shows the overlay only after a retry was attempted", () => {
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: false,
        stallElapsed: true,
        mixedBlocked: false,
        stallRetryCount: 0,
      })
    ).toBe(false);
    expect(
      embedStallOverlayVisible({
        loaded: true,
        progressed: false,
        stallElapsed: true,
        mixedBlocked: false,
        stallRetryCount: 1,
      })
    ).toBe(true);
  });

  it("hides the overlay after progress", () => {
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
});

describe("same-site embed proxy selection", () => {
  it("selects proxySrc for Safari in default variant", () => {
    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed-host.example/embed/movie/550",
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "default",
      })
    ).toEqual({
      src: "/api/sources/embed-proxy/tok/embed/movie/550",
      usingProxy: true,
    });
  });
});

describe("admin embed test variants", () => {
  it("reads the embedTest=1 flag", () => {
    expect(embedTestRequested("?embedTest=1")).toBe(true);
    expect(embedTestRequested("")).toBe(false);
  });

  it("shows the panel only for an admin who asked for it", () => {
    expect(embedTestPanelVisible({ requested: true, isAdmin: true })).toBe(true);
    expect(embedTestPanelVisible({ requested: false, isAdmin: true })).toBe(false);
  });

  it("relaxed admin sandbox omits popup and navigation tokens", () => {
    for (const token of [
      "allow-popups",
      "allow-popups-to-escape-sandbox",
      "allow-forms",
      "allow-top-navigation",
    ]) {
      expect(RELAXED_EMBED_SANDBOX.split(" ")).not.toContain(token);
    }
    expect(embedFrameAttrs("default").sandbox).toBe(
      "allow-scripts allow-same-origin allow-presentation"
    );
  });
});