import { describe, expect, it } from "vitest";
import {
  decideLiveRemuxRestart,
  liveRemuxBackoffMs,
  recordLiveRemuxProcessExit,
  redactUrlForRemuxLog,
  LIVE_REMUX_STABLE_RUN_MS,
} from "./live-copy-remux-restart";

describe("live copy remux restart policy", () => {
  it("uses exponential backoff after quick exits", () => {
    expect(liveRemuxBackoffMs(0)).toBe(0);
    expect(liveRemuxBackoffMs(1)).toBe(1000);
    expect(liveRemuxBackoffMs(2)).toBe(2000);
    expect(liveRemuxBackoffMs(5)).toBe(16_000);
  });

  it("allows spawn when backoff elapsed", () => {
    const now = 100_000;
    const decision = decideLiveRemuxRestart({
      nowMs: now,
      lastExitAtMs: now - 5_000,
      consecutiveQuickExits: 2,
      restartTimestamps: [],
    });
    expect(decision).toEqual({ action: "spawn", backoffMs: 0 });
  });

  it("waits when inside backoff window", () => {
    const now = 100_000;
    const decision = decideLiveRemuxRestart({
      nowMs: now,
      lastExitAtMs: now - 500,
      consecutiveQuickExits: 2,
      restartTimestamps: [],
    });
    expect(decision.action).toBe("wait");
    if (decision.action === "wait") {
      expect(decision.backoffMs).toBeGreaterThan(1000);
    }
  });

  it("exhausts after too many restarts in the window", () => {
    const now = 200_000;
    const stamps = Array.from({ length: 8 }, (_, i) => now - i * 1000);
    expect(
      decideLiveRemuxRestart({
        nowMs: now,
        lastExitAtMs: now - 100,
        consecutiveQuickExits: 1,
        restartTimestamps: stamps,
      }).action
    ).toBe("exhausted");
  });

  it("resets quick-exit counter after a stable run", () => {
    const t0 = 0;
    const out = recordLiveRemuxProcessExit({
      procStartedAtMs: t0,
      exitAtMs: t0 + LIVE_REMUX_STABLE_RUN_MS,
      consecutiveQuickExits: 4,
      restartTimestamps: [1, 2, 3],
    });
    expect(out.consecutiveQuickExits).toBe(0);
    expect(out.restartTimestamps).toEqual([]);
  });

  it("redacts credentials and query strings from upstream logs", () => {
    expect(
      redactUrlForRemuxLog(
        "https://user:secret@cdn.example/live/1.m3u8?token=abc"
      )
    ).toBe("https://cdn.example/live/1.m3u8");
  });
});