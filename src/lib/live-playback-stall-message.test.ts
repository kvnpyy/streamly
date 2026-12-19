import { describe, expect, it } from "vitest";
import { buildLiveStartupStallErrorMessage } from "./live-playback-stall-message";

const TIZEN_UA =
  "Mozilla/5.0 (SMART-TV; LINUX; Tizen 6.0) AppleWebKit/537.36 SamsungBrowser/4.0 Chrome/120.0.0.0 TV Safari/537.36";

describe("buildLiveStartupStallErrorMessage", () => {
  it("mentions single-connection providers on TV, not Chrome extensions", () => {
    const msg = buildLiveStartupStallErrorMessage({ userAgent: TIZEN_UA });
    expect(msg).toContain("one stream at a time");
    expect(msg).not.toContain("Incognito");
    expect(msg).not.toContain("Wallet");
  });

  it("keeps Chromium extension guidance on desktop Chrome", () => {
    const msg = buildLiveStartupStallErrorMessage({
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
    });
    expect(msg).toContain("Incognito");
    expect(msg).toContain("browser extension");
  });
});