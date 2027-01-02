import { describe, expect, it, vi } from "vitest";
import { providerHealthDue } from "@/lib/video-providers/health-schedule";

vi.mock("@/lib/video-providers/settings", () => ({
  readVideoProvidersSiteOptions: async () => ({ healthCheckIntervalMinutes: 5, httpAllowlistHosts: [] }),
}));

vi.mock("@/lib/site-settings", () => ({
  getSiteSettingJson: async () => ({ at: 1_000 }),
  setSiteSettingJson: async () => {},
}));

describe("providerHealthDue", () => {
  it("skips until interval elapses", async () => {
    const at = 1_000 + 5 * 60_000 - 1;
    const result = await providerHealthDue(at);
    expect(result.due).toBe(false);
    expect(result.nextRunInMs).toBe(1);
  });

  it("runs when interval elapsed", async () => {
    const at = 1_000 + 5 * 60_000;
    const result = await providerHealthDue(at);
    expect(result.due).toBe(true);
  });
});