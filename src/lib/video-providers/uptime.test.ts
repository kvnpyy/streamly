import { describe, expect, it } from "vitest";
import {
  recordUptimeOutcome,
  uptimePercentage,
  UPTIME_WINDOW_MAX,
} from "@/lib/video-providers/uptime";

describe("uptime ring", () => {
  it("computes percentage from counts", () => {
    expect(
      uptimePercentage({ ring: "11", successCount: 2, windowCount: 2 })
    ).toBe(100);
    expect(
      uptimePercentage({ ring: "10", successCount: 1, windowCount: 2 })
    ).toBe(50);
  });

  it("drops oldest sample at capacity", () => {
    let w = { ring: "", successCount: 0, windowCount: 0 };
    for (let i = 0; i < UPTIME_WINDOW_MAX; i++) {
      w = recordUptimeOutcome(w, true);
    }
    expect(w.windowCount).toBe(UPTIME_WINDOW_MAX);
    expect(w.successCount).toBe(UPTIME_WINDOW_MAX);
    w = recordUptimeOutcome(w, false);
    expect(w.windowCount).toBe(UPTIME_WINDOW_MAX);
    expect(w.successCount).toBe(UPTIME_WINDOW_MAX - 1);
    expect(w.ring.length).toBe(UPTIME_WINDOW_MAX);
  });
});