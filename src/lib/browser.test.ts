import { describe, expect, it, vi } from "vitest";
import {
  chromiumWalletExtensionPlaybackHint,
  isChromiumBasedDesktopBrowser,
} from "./browser";

const TIZEN_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";

const DESKTOP_CHROME_UA =
  "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36";

describe("isChromiumBasedDesktopBrowser", () => {
  it("excludes Samsung Tizen TV browsers that embed Chrome in the UA", () => {
    vi.stubGlobal("navigator", { userAgent: TIZEN_UA });
    expect(isChromiumBasedDesktopBrowser()).toBe(false);
    vi.unstubAllGlobals();
  });

  it("includes desktop Chrome", () => {
    vi.stubGlobal("navigator", { userAgent: DESKTOP_CHROME_UA });
    expect(isChromiumBasedDesktopBrowser()).toBe(true);
    vi.unstubAllGlobals();
  });
});

describe("chromiumWalletExtensionPlaybackHint", () => {
  it("does not suggest Chrome extensions on a TV browser", () => {
    vi.stubGlobal("navigator", { userAgent: TIZEN_UA });
    expect(chromiumWalletExtensionPlaybackHint()).toBeNull();
    vi.unstubAllGlobals();
  });
});