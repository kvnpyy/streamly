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
  embedDirectSessionKey,
  embedSessionPrefersDirectEmbed,
  selectEmbedFrameSrc,
  sourceIdFromEmbedProxyToken,
} from "./embed-fallback";
import { createEmbedProxyToken } from "./embed-proxy";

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

describe("embed proxy session direct preference", () => {
  it("reads source id from proxy token payload", () => {
    const token = createEmbedProxyToken({ userId: "u1", sourceId: "src-abc" });
    expect(sourceIdFromEmbedProxyToken(token)).toBe("src-abc");
  });

  it("skips proxy when session flag is set for that source", () => {
    const token = createEmbedProxyToken({ userId: "u1", sourceId: "src-abc" });
    const proxySrc = `/api/sources/embed-proxy/${token}/embed/movie/550`;
    const storage = new Map<string, string>();
    storage.set(embedDirectSessionKey("src-abc"), "1");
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
    expect(embedSessionPrefersDirectEmbed(proxySrc, mem)).toBe(true);
    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed-host.example/embed/movie/550",
        proxySrc,
        activeVariant: "default",
        skipProxyForSession: embedSessionPrefersDirectEmbed(proxySrc, mem),
      })
    ).toEqual({
      src: "https://embed-host.example/embed/movie/550",
      usingProxy: false,
    });
  });
});