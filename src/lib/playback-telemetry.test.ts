import * as Sentry from "@sentry/nextjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  LIVE_STALL_RECOVERY_FOLLOWUP_MS,
  __resetPlaybackTelemetryForTests,
  beginLivePlaybackSession,
  endLivePlaybackSession,
  flushLivePlayheadFreezeStallFollowup,
  noteLivePlayheadFreezeStall,
  noteLiveSessionStall,
} from "./playback-telemetry";

vi.mock("@sentry/nextjs", () => ({
  captureMessage: vi.fn(),
  addBreadcrumb: vi.fn(),
}));

const freezeNote = {
  hlsErrorDetail: "playhead_freeze",
  bufferAheadSec: 2.5,
  recoveryAction: "reload",
  playheadStuck: true,
  videoPaused: false,
  msSinceLastPlay: 100,
  msSinceLastPlaying: 80,
  documentHidden: false,
  readyState: 3,
  stuckMs: 3200,
  secSinceChannelStart: 4.2,
  secSinceLastDisplayModeChange: null,
} as const;

function lastCaptureExtra(): Record<string, unknown> {
  const call = vi.mocked(Sentry.captureMessage).mock.calls.at(-1);
  expect(call).toBeDefined();
  const opts = call![1] as { extra?: Record<string, unknown> };
  return opts.extra ?? {};
}

describe("playback telemetry playhead freeze stall", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    process.env.NEXT_PUBLIC_SENTRY_DSN = "https://public@o0.ingest.sentry.io/1";
    __resetPlaybackTelemetryForTests();
    vi.mocked(Sentry.captureMessage).mockClear();
    beginLivePlaybackSession();
  });

  afterEach(() => {
    __resetPlaybackTelemetryForTests();
    vi.useRealTimers();
    delete process.env.NEXT_PUBLIC_SENTRY_DSN;
  });

  it("emits once with recovered after 5s when the playhead moved", () => {
    let currentTime = 12;
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 12,
      readCurrentTime: () => currentTime,
    });
    expect(Sentry.captureMessage).not.toHaveBeenCalled();
    currentTime = 12.5;
    vi.advanceTimersByTime(LIVE_STALL_RECOVERY_FOLLOWUP_MS);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
    const extra = lastCaptureExtra();
    expect(extra.recoveredWithin5s).toBe("recovered");
    expect(extra.stuckMs).toBe(3200);
    expect(extra.msSinceLastPlay).toBe(100);
    expect(JSON.stringify(extra)).not.toMatch(/https?:\/\//i);
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 20,
      readCurrentTime: () => currentTime,
    });
    vi.advanceTimersByTime(LIVE_STALL_RECOVERY_FOLLOWUP_MS);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
  });

  it("emits with not_recovered when the playhead stayed put", () => {
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 40,
      readCurrentTime: () => 40.02,
    });
    vi.advanceTimersByTime(LIVE_STALL_RECOVERY_FOLLOWUP_MS);
    expect(lastCaptureExtra().recoveredWithin5s).toBe("not_recovered");
  });

  it("emits unknown when the session ends before 5s", () => {
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 9,
      readCurrentTime: () => 9,
    });
    endLivePlaybackSession(1);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
    expect(lastCaptureExtra().recoveredWithin5s).toBe("unknown");
    vi.advanceTimersByTime(LIVE_STALL_RECOVERY_FOLLOWUP_MS);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
  });

  it("flushes unknown when the watchdog channel scope ends first", () => {
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 5,
      readCurrentTime: () => 5,
    });
    flushLivePlayheadFreezeStallFollowup();
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
    expect(lastCaptureExtra().recoveredWithin5s).toBe("unknown");
    endLivePlaybackSession(0);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
  });

  it("flushes unknown on channel followup cancel without attaching to the next channel", () => {
    let ch1Time = 7;
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 7,
      readCurrentTime: () => ch1Time,
    });
    flushLivePlayheadFreezeStallFollowup();
    expect(lastCaptureExtra().recoveredWithin5s).toBe("unknown");
    ch1Time = 20;
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 20,
      readCurrentTime: () => ch1Time,
    });
    vi.advanceTimersByTime(LIVE_STALL_RECOVERY_FOLLOWUP_MS);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
  });

  it("invalidates an old channel timer so it cannot emit on the next channel", () => {
    let time = 3;
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 3,
      readCurrentTime: () => time,
    });
    flushLivePlayheadFreezeStallFollowup();
    beginLivePlaybackSession();
    time = 50;
    noteLivePlayheadFreezeStall(freezeNote, {
      baselineCurrentTime: 50,
      readCurrentTime: () => 55,
    });
    vi.advanceTimersByTime(LIVE_STALL_RECOVERY_FOLLOWUP_MS);
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(2);
    const secondOpts = vi.mocked(Sentry.captureMessage).mock.calls[1]![1] as {
      extra?: { recoveredWithin5s?: string };
    };
    expect(secondOpts.extra?.recoveredWithin5s).toBe("recovered");
  });

  it("keeps immediate stall reporting for non-freeze callers", () => {
    noteLiveSessionStall({
      hlsErrorDetail: "startup_stall",
      bufferAheadSec: 0.2,
      recoveryAction: "startup_stall",
      playheadStuck: true,
    });
    expect(Sentry.captureMessage).toHaveBeenCalledTimes(1);
    expect(lastCaptureExtra().hlsErrorDetail).toBe("startup_stall");
    expect(lastCaptureExtra().recoveredWithin5s).toBeUndefined();
  });
});