import { describe, expect, it, vi } from "vitest";
import { readStreamSourcesSiteOptions } from "@/lib/stream-sources/settings";

vi.mock("@/lib/site-settings", () => ({
  getSiteSettingJson: async () => ({ iptvFallbackEnabled: true }),
  setSiteSettingJson: async () => {},
}));

describe("IPTV fallback setting", () => {
  it("defaults fallback to enabled", async () => {
    const opts = await readStreamSourcesSiteOptions();
    expect(opts.iptvFallbackEnabled).toBe(true);
  });
});