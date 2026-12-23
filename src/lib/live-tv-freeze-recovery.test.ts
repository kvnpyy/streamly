import { describe, expect, it } from "vitest";
import {
  GENTLE_LIVE_DECODER_STALL_MIN_MS,
  TV_LIVE_DECODER_STALL_MS,
  TV_LIVE_FREEZE_STUCK_MS,
  TV_LIVE_MAX_AUTO_REINITS,
  TV_LIVE_MIN_PLAYHEAD_SEC,
  TV_LIVE_STARTUP_STALL_MS,
  TV_LIVE_RECOVERY_COOLDOWN_MS,
  bufferAheadAtPlayhead,
  initialTvLiveFreezeWatchState,
  isGentleDecoderStall,
  liveFreezeRecoveryCountsTowardRemux,
  nextGentleLiveFreezeAction,
  nextTvLiveFreezeAction,
  playheadLooksStuck,
  sampleTvLiveFreezeWatch,
  shouldSwitchLiveToRemux,
  stepAfterTvLiveFreezeAction,
  stuckRecoveryCountsTowardRemux,
  tvLiveFullscreenResumeAction,
  type TvLiveFreezeInputs,
} from "@/lib/live-tv-freeze-recovery";
import { buildLiveSessionEvent } from "./live-session-health";

function base(over: Partial<TvLiveFreezeInputs> = {}): TvLiveFreezeInputs {
  return {
    nowMs: 40_000,
    currentTime: 45,
    lastCurrentTime: 45,
    paused: false,
    hasError: false,
    sawProgress: true,
    stuckMs: TV_LIVE_FREEZE_STUCK_MS,
    waitingMs: 0,
    bufferAheadSec: 0.1,
    readyState: 3,
    recoveryStep: 0,
    lastRecoveryAtMs: 0,
    ...over,
  };
}

describe("bufferAheadAtPlayhead", () => {
  it("only counts the range that contains the playhead", () => {
    const buffered = {
      length: 2,
      start: (i: number) => (i === 0 ? 0 : 80),
      end: (i: number) => (i === 0 ? 12 : 120),
    };
    expect(bufferAheadAtPlayhead(buffered, 10)).toBeCloseTo(2);
    expect(bufferAheadAtPlayhead(buffered, 40)).toBe(0);
  });

  it("is zero with an empty buffer", () => {
    expect(
      bufferAheadAtPlayhead({ length: 0, start: () => 0, end: () => 0 }, 12)
    ).toBe(0);
  });
});

describe("playheadLooksStuck", () => {
  it("ignores the first sample", () => {
    expect(playheadLooksStuck(12, -1)).toBe(false);
  });

  it("treats sub-0.25s motion as stuck", () => {
    expect(playheadLooksStuck(12.05, 12)).toBe(true);
    expect(playheadLooksStuck(12.4, 12)).toBe(false);
  });
});

describe("nextTvLiveFreezeAction", () => {
  it("does nothing while joining before a frame is on screen", () => {
    expect(
      nextTvLiveFreezeAction(
        base({
          sawProgress: false,
          readyState: 1,
          stuckMs: 2_000,
          currentTime: TV_LIVE_MIN_PLAYHEAD_SEC - 0.5,
          lastCurrentTime: TV_LIVE_MIN_PLAYHEAD_SEC - 0.5,
        })
      )
    ).toBe("none");
  });

  it("reloads when Silk is stuck on the opening frame", () => {
    expect(
      nextTvLiveFreezeAction(
        base({
          sawProgress: false,
          currentTime: 0.04,
          lastCurrentTime: 0.04,
          readyState: 2,
          stuckMs: TV_LIVE_STARTUP_STALL_MS,
          bufferAheadSec: 0.2,
        })
      )
    ).toBe("reload");
  });

  it("does nothing when paused, errored, or the playhead is moving", () => {
    expect(nextTvLiveFreezeAction(base({ paused: true }))).toBe("none");
    expect(nextTvLiveFreezeAction(base({ hasError: true }))).toBe("none");
    expect(
      nextTvLiveFreezeAction(base({ currentTime: 48, lastCurrentTime: 45 }))
    ).toBe("none");
  });

  it("respects the recovery cooldown", () => {
    expect(
      nextTvLiveFreezeAction(
        base({
          nowMs: 30_000,
          lastRecoveryAtMs: 30_000 - (TV_LIVE_RECOVERY_COOLDOWN_MS - 200),
        })
      )
    ).toBe("none");
  });

  it("escalates play → media → reload → reinit when data is still buffered", () => {
    const buffered = { bufferAheadSec: 2 };
    expect(nextTvLiveFreezeAction(base({ ...buffered, recoveryStep: 0 }))).toBe(
      "play"
    );
    expect(nextTvLiveFreezeAction(base({ ...buffered, recoveryStep: 1 }))).toBe(
      "media"
    );
    expect(nextTvLiveFreezeAction(base({ ...buffered, recoveryStep: 2 }))).toBe(
      "reload"
    );
    expect(nextTvLiveFreezeAction(base({ ...buffered, recoveryStep: 3 }))).toBe(
      "reinit"
    );
    expect(
      nextTvLiveFreezeAction(
        base({
          ...buffered,
          recoveryStep: 3,
          reinitCount: TV_LIVE_MAX_AUTO_REINITS,
        })
      )
    ).toBe("none");
  });

  it("rebuilds when a long session is stuck with nothing left at the playhead", () => {
    expect(
      nextTvLiveFreezeAction(base({ bufferAheadSec: 0, recoveryStep: 0 }))
    ).toBe("reinit");
    expect(
      nextTvLiveFreezeAction(base({ bufferAheadSec: 0.2, recoveryStep: 1 }))
    ).toBe("reinit");
    expect(
      nextTvLiveFreezeAction(
        base({
          bufferAheadSec: 0,
          reinitCount: TV_LIVE_MAX_AUTO_REINITS,
        })
      )
    ).toBe("none");
  });

  it("does not treat a short wait with distant buffer as a decoder stall", () => {
    expect(
      nextTvLiveFreezeAction(
        base({
          stuckMs: 1_000,
          waitingMs: 4_000,
          bufferAheadSec: 40,
          readyState: 3,
        })
      )
    ).toBe("none");
  });

  it("treats a long wait with data at the playhead as a decoder stall", () => {
    expect(
      nextTvLiveFreezeAction(
        base({
          stuckMs: 1_000,
          waitingMs: TV_LIVE_DECODER_STALL_MS,
          bufferAheadSec: 2,
          readyState: 3,
        })
      )
    ).toBe("play");
  });

  it("does not treat empty-buffer waiting as a decoder stall", () => {
    expect(
      nextTvLiveFreezeAction(
        base({
          stuckMs: 1_000,
          waitingMs: TV_LIVE_DECODER_STALL_MS,
          bufferAheadSec: 0.1,
          readyState: 2,
        })
      )
    ).toBe("none");
  });

  it("advances the step without resetting to a snap path", () => {
    expect(stepAfterTvLiveFreezeAction("play")).toBe(1);
    expect(stepAfterTvLiveFreezeAction("media")).toBe(2);
    expect(stepAfterTvLiveFreezeAction("reload")).toBe(3);
    expect(stepAfterTvLiveFreezeAction("reinit")).toBe(3);
    expect(stepAfterTvLiveFreezeAction("none")).toBe(3);
  });

  it("recovers a paused fullscreen freeze the way a channel flip would", () => {
    expect(
      nextTvLiveFreezeAction(
        base({
          paused: true,
          fullscreen: true,
          recoveryStep: 3,
        })
      )
    ).toBe("reinit");
    expect(
      nextTvLiveFreezeAction(
        base({
          paused: true,
          fullscreen: false,
          recoveryStep: 3,
        })
      )
    ).toBe("none");
  });
});

describe("sampleTvLiveFreezeWatch", () => {
  it("escalates after a long stuck playhead even if timeupdate would have stopped", () => {
    let state = initialTvLiveFreezeWatchState();
    const tick = (nowMs: number, currentTime: number) => {
      const out = sampleTvLiveFreezeWatch(state, {
        nowMs,
        currentTime,
        paused: false,
        hasError: false,
        readyState: 3,
        bufferAheadSec: 4,
      });
      state = out.state;
      return out.action;
    };

    expect(tick(0, 12)).toBe("none");
    expect(tick(1_000, 14)).toBe("none");
    expect(tick(2_000, 14)).toBe("none");
    expect(tick(2_000 + TV_LIVE_FREEZE_STUCK_MS, 14)).toBe("play");
    expect(tick(2_000 + TV_LIVE_FREEZE_STUCK_MS + 21_000, 14)).toBe("media");
    expect(tick(2_000 + TV_LIVE_FREEZE_STUCK_MS + 42_000, 14)).toBe("reload");
    expect(tick(2_000 + TV_LIVE_FREEZE_STUCK_MS + 63_000, 14)).toBe("reinit");
  });

  it("does not recover a user pause", () => {
    let state = initialTvLiveFreezeWatchState();
    const playing = sampleTvLiveFreezeWatch(state, {
      nowMs: 0,
      currentTime: 20,
      paused: false,
      hasError: false,
      readyState: 3,
      bufferAheadSec: 4,
    });
    state = playing.state;
    const held = sampleTvLiveFreezeWatch(state, {
      nowMs: TV_LIVE_FREEZE_STUCK_MS + 5_000,
      currentTime: 20,
      paused: true,
      hasError: false,
      readyState: 3,
      bufferAheadSec: 4,
    });
    expect(held.action).toBe("none");
  });
});

describe("nextGentleLiveFreezeAction", () => {
  it("starts a stuck desktop playhead with startLoad at the playhead", () => {
    expect(nextGentleLiveFreezeAction(base({ recoveryStep: 0 }))).toBe(
      "reload"
    );
  });

  it("keeps empty-buffer starvation on startLoad and never seeks", () => {
    expect(
      nextGentleLiveFreezeAction(
        base({
          recoveryStep: 2,
          bufferAheadSec: 0,
          readyState: 1,
          waitingMs: 20_000,
        })
      )
    ).toBe("reload");
  });

  it("waits for 3s of stuck time before a gentle decoder stall reload", () => {
    const decoder = base({
      stuckMs: 1_000,
      bufferAheadSec: 3,
      readyState: 3,
      waitingMs: 0,
    });
    expect(nextGentleLiveFreezeAction(decoder)).toBe("none");
    expect(
      nextGentleLiveFreezeAction({
        ...decoder,
        stuckMs: GENTLE_LIVE_DECODER_STALL_MIN_MS,
      })
    ).toBe("reload");
  });

  it("uses recoverMediaError only after a gentle kick failed a decoder stall", () => {
    const decoder = base({
      stuckMs: GENTLE_LIVE_DECODER_STALL_MIN_MS,
      bufferAheadSec: 3,
      readyState: 3,
      waitingMs: 0,
    });
    expect(isGentleDecoderStall({
      playheadStuck: true,
      bufferAheadSec: 3,
      readyState: 3,
    })).toBe(true);
    expect(nextGentleLiveFreezeAction(decoder)).toBe("reload");
    expect(
      nextGentleLiveFreezeAction({ ...decoder, recoveryStep: 1 })
    ).toBe("media");
    expect(
      nextGentleLiveFreezeAction({ ...decoder, recoveryStep: 2 })
    ).toBe("reinit");
  });

  it("does not treat a short wait with no buffer as a decoder stall", () => {
    expect(
      isGentleDecoderStall({
        playheadStuck: true,
        bufferAheadSec: 0.2,
        readyState: 2,
      })
    ).toBe(false);
  });
});

describe("gentle pause, resume, and channel start", () => {
  const liveSample = (
    nowMs: number,
    over: Partial<{
      currentTime: number;
      paused: boolean;
      bufferAheadSec: number;
      sawProgress: boolean;
    }> = {}
  ) => ({
    nowMs,
    currentTime: over.currentTime ?? 21,
    paused: over.paused ?? false,
    hasError: false,
    readyState: 3,
    bufferAheadSec: over.bufferAheadSec ?? 4,
    ...over,
  });

  it("does not recover when the next sample after resume lands 100–200 ms after motion starts", () => {
    let state = initialTvLiveFreezeWatchState();
    state = sampleTvLiveFreezeWatch(
      state,
      liveSample(0, { currentTime: 20 }),
      "gentle"
    ).state;
    state = sampleTvLiveFreezeWatch(
      state,
      liveSample(1_000, { currentTime: 21 }),
      "gentle"
    ).state;
    state = sampleTvLiveFreezeWatch(
      state,
      liveSample(5_000, { currentTime: 22, paused: true }),
      "gentle"
    ).state;
    const soonAfterResume = sampleTvLiveFreezeWatch(
      state,
      liveSample(5_150, { currentTime: 22.12, paused: false }),
      "gentle"
    );
    expect(soonAfterResume.action).toBe("none");
  });

  it("does not recover after a long pause and immediate resume", () => {
    let state = initialTvLiveFreezeWatchState();
    state = sampleTvLiveFreezeWatch(
      state,
      liveSample(0, { currentTime: 40 }),
      "gentle"
    ).state;
    state = sampleTvLiveFreezeWatch(
      state,
      liveSample(60_000, { currentTime: 40, paused: true }),
      "gentle"
    ).state;
    const resumed = sampleTvLiveFreezeWatch(
      state,
      liveSample(60_150, { currentTime: 40.05, paused: false }),
      "gentle"
    );
    expect(resumed.action).toBe("none");
  });

  it("does not recover on a brief stuck sample right after channel join", () => {
    const first = sampleTvLiveFreezeWatch(
      initialTvLiveFreezeWatchState(),
      liveSample(0, { currentTime: 0.2 }),
      "gentle"
    );
    expect(first.action).toBe("none");
    const briefStuck = sampleTvLiveFreezeWatch(first.state, {
      nowMs: 1_000,
      currentTime: 0.2,
      paused: false,
      hasError: false,
      readyState: 3,
      bufferAheadSec: 4,
    }, "gentle");
    expect(briefStuck.action).toBe("none");
  });

  it("reloads at the first gentle sample at or after 3 s of decoder stall", () => {
    const state = sampleTvLiveFreezeWatch(
      initialTvLiveFreezeWatchState(),
      liveSample(0, { currentTime: 31 }),
      "gentle"
    ).state;
    expect(
      sampleTvLiveFreezeWatch(
        state,
        liveSample(2_000, { currentTime: 31 }),
        "gentle"
      ).action
    ).toBe("none");
    expect(
      sampleTvLiveFreezeWatch(
        state,
        liveSample(3_000, { currentTime: 31 }),
        "gentle"
      ).action
    ).toBe("reload");
  });

  it("keeps steady playback on none", () => {
    let state = initialTvLiveFreezeWatchState();
    for (let t = 0; t <= 20_000; t += 1_000) {
      const out = sampleTvLiveFreezeWatch(
        state,
        liveSample(t, { currentTime: 10 + t / 1_000 }),
        "gentle"
      );
      expect(out.action).toBe("none");
      state = out.state;
    }
  });
});

describe("sampleTvLiveFreezeWatch gentle policy", () => {
  it("polls a stuck desktop playhead into startLoad, then media only if buffer remains", () => {
    let state = initialTvLiveFreezeWatchState();
    const tick = (nowMs: number, currentTime: number) => {
      const out = sampleTvLiveFreezeWatch(
        state,
        {
          nowMs,
          currentTime,
          paused: false,
          hasError: false,
          readyState: 3,
          bufferAheadSec: 4,
        },
        "gentle"
      );
      state = out.state;
      return out.action;
    };

    expect(tick(0, 12)).toBe("none");
    expect(tick(1_000, 14)).toBe("none");
    expect(tick(2_000 + TV_LIVE_FREEZE_STUCK_MS, 14)).toBe("reload");
    expect(tick(2_000 + TV_LIVE_FREEZE_STUCK_MS + 21_000, 14)).toBe("media");
    expect(tick(2_000 + TV_LIVE_FREEZE_STUCK_MS + 42_000, 14)).toBe("reinit");
  });
});

describe("live remux budget", () => {
  it("does not count gentle decoder recoveries below the stuck threshold", () => {
    expect(
      liveFreezeRecoveryCountsTowardRemux({
        policy: "gentle",
        action: "reload",
        stuckMs: 500,
        decoderStall: true,
      })
    ).toBe(false);
    expect(
      liveFreezeRecoveryCountsTowardRemux({
        policy: "gentle",
        action: "reload",
        stuckMs: GENTLE_LIVE_DECODER_STALL_MIN_MS,
        decoderStall: true,
      })
    ).toBe(true);
    expect(
      liveFreezeRecoveryCountsTowardRemux({
        policy: "tv",
        action: "reload",
        stuckMs: 500,
        decoderStall: true,
      })
    ).toBe(true);
  });

  it("counts stream recoveries and switches after two, once", () => {
    expect(stuckRecoveryCountsTowardRemux("play")).toBe(false);
    expect(stuckRecoveryCountsTowardRemux("reload")).toBe(true);
    expect(
      shouldSwitchLiveToRemux({
        stuckRecoveries: 1,
        remuxActive: false,
        gaveUp: false,
      })
    ).toBe(false);
    expect(
      shouldSwitchLiveToRemux({
        stuckRecoveries: 2,
        remuxActive: false,
        gaveUp: false,
      })
    ).toBe(true);
    expect(
      shouldSwitchLiveToRemux({
        stuckRecoveries: 3,
        remuxActive: true,
        gaveUp: false,
      })
    ).toBe(false);
    expect(
      shouldSwitchLiveToRemux({
        stuckRecoveries: 2,
        remuxActive: false,
        gaveUp: true,
      })
    ).toBe(false);
  });
});

describe("live stall report fields", () => {
  it("includes diagnostics without URLs or credentials", () => {
    const event = buildLiveSessionEvent("stall", "desktop", {
      hlsErrorDetail: "playhead_freeze",
      bufferAheadSec: 2.5,
      recoveryAction: "reload",
      playheadStuck: true,
      videoPaused: false,
      msSinceLastPlay: 420,
      msSinceLastPlaying: 380,
      documentHidden: false,
      readyState: 3,
      stuckMs: 3100,
      secSinceChannelStart: 12.4,
      secSinceLastDisplayModeChange: null,
      recoveredWithin5s: "unknown",
    });
    const serialized = JSON.stringify(event.extra);
    expect(serialized).not.toMatch(/https?:\/\//i);
    expect(serialized).not.toMatch(/\/api\/stream/i);
    expect(event.extra.recoveredWithin5s).toBe("unknown");
    expect(event.extra.stuckMs).toBe(3100);
    expect(event.extra.secSinceLastDisplayModeChange).toBeNull();
  });

  it("records recovered, not recovered, and unknown outcomes", () => {
    expect(
      buildLiveSessionEvent("stall", "mobile", {
        hlsErrorDetail: "playhead_freeze",
        recoveredWithin5s: "recovered",
      }).extra.recoveredWithin5s
    ).toBe("recovered");
    expect(
      buildLiveSessionEvent("stall", "mobile", {
        hlsErrorDetail: "playhead_freeze",
        recoveredWithin5s: "not_recovered",
      }).extra.recoveredWithin5s
    ).toBe("not_recovered");
    expect(
      buildLiveSessionEvent("stall", "mobile", {
        hlsErrorDetail: "playhead_freeze",
        recoveredWithin5s: "unknown",
      }).extra.recoveredWithin5s
    ).toBe("unknown");
  });
});

describe("tvLiveFullscreenResumeAction", () => {
  it("reloads when fullscreen paused the element, otherwise only plays", () => {
    expect(
      tvLiveFullscreenResumeAction({ paused: true, hasError: false })
    ).toBe("reload");
    expect(
      tvLiveFullscreenResumeAction({ paused: false, hasError: false })
    ).toBe("play");
    expect(
      tvLiveFullscreenResumeAction({ paused: true, hasError: true })
    ).toBe("none");
  });
});
