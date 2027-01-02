import { describe, expect, it } from "vitest";
import {
  EMBED_STALL_TIMEOUT_MS,
  RELAXED_EMBED_SANDBOX,
  embedFrameAttrs,
  embedStallOverlayVisible,
  embedStallShouldAutoRetry,
  embedTestPanelVisible,
  embedTestRequested,
  DEFAULT_EMBED_SANDBOX,
  resolveEmbedPlaybackMode,
  selectEmbedFrameSrc,
  shouldAttemptEmbedProxyRequest,
  sourceIdFromEmbedProxyToken,
} from "./embed-fallback";
import { createEmbedProxyToken } from "./embed-proxy";
import {
  isEmbedSourceChallenged,
  markEmbedSourceChallenged,
} from "./embed-challenged-storage";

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
      "allow-top-navigation",
    ]) {
      expect(RELAXED_EMBED_SANDBOX.split(" ")).not.toContain(token);
    }
    expect(embedFrameAttrs("default").sandbox).toBe(DEFAULT_EMBED_SANDBOX);
    expect(DEFAULT_EMBED_SANDBOX.split(" ")).toContain("allow-forms");
    expect(embedFrameAttrs("default").referrerPolicy).toBe(
      "strict-origin-when-cross-origin"
    );
  });
});

describe("embed challenged playback mode", () => {
  it("reads source id from proxy token payload", () => {
    const token = createEmbedProxyToken({ userId: "u1", sourceId: "src-abc" });
    expect(sourceIdFromEmbedProxyToken(token)).toBe("src-abc");
  });

  it("uses new-tab panel mode when localStorage marks the source challenged", () => {
    const storage = new Map<string, string>();
    const mem: Storage = {
      getItem: (k) => storage.get(k) ?? null,
      setItem: (k, v) => {
        storage.set(k, v);
      },
      removeItem: (k) => {
        storage.delete(k);
      },
      clear: () => storage.clear(),
      key: () => null,
      length: 0,
    };
    markEmbedSourceChallenged("src-abc", mem, 5_000);
    expect(isEmbedSourceChallenged("src-abc", mem, 6_000)).toBe(true);
    expect(
      resolveEmbedPlaybackMode({
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "default",
        sourceChallenged: true,
      })
    ).toBe("new-tab-panel");
    expect(
      shouldAttemptEmbedProxyRequest({
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "default",
        sourceChallenged: true,
      })
    ).toBe(false);
  });
});