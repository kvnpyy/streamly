"use client";

import { useEffect, type RefObject } from "react";
import type Hls from "hls.js";
import { applyTvLiveFreezeAction } from "@/lib/live-hls-playback";
import {
  bufferAheadAtPlayhead,
  initialTvLiveFreezeWatchState,
  liveFreezeRecoveryCountsTowardRemux,
  sampleTvLiveFreezeWatch,
  shouldSwitchLiveToRemux,
  TV_LIVE_PLAYHEAD_EPS_SEC,
  type LiveFreezePolicy,
} from "@/lib/live-tv-freeze-recovery";
import {
  noteLiveSessionStall,
  noteLiveStallRecoveryWithin5s,
} from "@/lib/playback-telemetry";
import { isTvOrSilkUserAgent } from "@/lib/tv-user-agent";

const LIVE_FREEZE_TICK_MS = 1_000;
const LIVE_STALL_RECOVERY_FOLLOWUP_MS = 5_000;

export type UseTvLiveFreezeWatchdogParams = {
  open: boolean;
  isLive: boolean;
  /**
   * Fire TV Silk episode playback can paint one frame and never move.
   * Watch that the same way as live, without treating it as a channel.
   */
  startupWatch?: boolean;
  /** Changing channel resets the stuck-recovery count. */
  channelId: string | null;
  videoRef: RefObject<HTMLVideoElement | null>;
  hlsRef: RefObject<InstanceType<typeof Hls> | null>;
  remuxActive: boolean;
  remuxGaveUpRef: RefObject<boolean>;
  /** Same teardown + rebuild as flipping the channel. */
  onReinit: () => void;
  /** After two stuck recoveries, switch this channel onto the copy-remux window. */
  onRemuxBudget: () => void;
};

/**
 * Poll the playhead on every live client. Tizen stops firing `timeupdate`
 * when MSE wedges; desktop Chromium does the same. TV escalates
 * play → recoverMediaError → startLoad → rebuild when data is still
 * buffered. An empty playhead rebuilds immediately: play() cannot refill a
 * revoked segment, and recoverMediaError splits audio from video. Desktop and phones
 * start with startLoad() at the playhead, and only seek or rebuild on a
 * decoder stall (buffer still ahead).
 */
export function useTvLiveFreezeWatchdog(p: UseTvLiveFreezeWatchdogParams) {
  const {
    open,
    isLive,
    startupWatch = false,
    channelId,
    videoRef,
    hlsRef,
    remuxActive,
    remuxGaveUpRef,
    onReinit,
    onRemuxBudget,
  } = p;

  useEffect(() => {
    if (!open || (!isLive && !startupWatch)) return;

    const policy: LiveFreezePolicy = isTvOrSilkUserAgent() ? "tv" : "gentle";
    let state = initialTvLiveFreezeWatchState();
    let stuckRecoveries = 0;
    const channelStartedAtMs = performance.now();
    let lastPlayAtMs: number | null = null;
    let lastPlayingAtMs: number | null = null;
    let lastDisplayModeChangeAtMs: number | null = null;
    let recoveryFollowupTimer: number | null = null;
    let recoveryBaselineTime = 0;

    const clearRecoveryFollowup = (cancelled?: "unknown") => {
      if (recoveryFollowupTimer === null) return;
      window.clearTimeout(recoveryFollowupTimer);
      recoveryFollowupTimer = null;
      if (cancelled === "unknown") {
        noteLiveStallRecoveryWithin5s("unknown");
      }
    };

    const scheduleRecoveryFollowup = (baselineCurrentTime: number) => {
      clearRecoveryFollowup();
      recoveryBaselineTime = baselineCurrentTime;
      recoveryFollowupTimer = window.setTimeout(() => {
        recoveryFollowupTimer = null;
        const video = videoRef.current;
        if (!video) {
          noteLiveStallRecoveryWithin5s("unknown");
          return;
        }
        const moved =
          video.currentTime - recoveryBaselineTime > TV_LIVE_PLAYHEAD_EPS_SEC;
        noteLiveStallRecoveryWithin5s(moved ? "recovered" : "not_recovered");
      }, LIVE_STALL_RECOVERY_FOLLOWUP_MS);
    };

    const markDisplayModeChange = () => {
      lastDisplayModeChangeAtMs = performance.now();
    };

    const video = videoRef.current;
    const onPlay = () => {
      lastPlayAtMs = performance.now();
    };
    const onPlaying = () => {
      lastPlayingAtMs = performance.now();
    };
    video?.addEventListener("play", onPlay);
    video?.addEventListener("playing", onPlaying);
    document.addEventListener("fullscreenchange", markDisplayModeChange);
    video?.addEventListener("enterpictureinpicture", markDisplayModeChange);
    video?.addEventListener("leavepictureinpicture", markDisplayModeChange);

    const id = window.setInterval(() => {
      const el = videoRef.current;
      if (!el) return;
      const nowMs = performance.now();
      const bufferAheadSec = bufferAheadAtPlayhead(
        el.buffered,
        el.currentTime
      );
      const { state: next, action, stuckMs, decoderStall } =
        sampleTvLiveFreezeWatch(
          state,
          {
            nowMs,
            currentTime: el.currentTime,
            paused: el.paused,
            hasError: Boolean(el.error),
            readyState: el.readyState,
            bufferAheadSec,
            fullscreen: Boolean(document.fullscreenElement),
          },
          policy
        );
      state = next;
      if (action === "none") return;
      let switching = false;
      if (
        isLive &&
        liveFreezeRecoveryCountsTowardRemux({
          policy,
          action,
          stuckMs,
          decoderStall,
        })
      ) {
        stuckRecoveries += 1;
        switching = shouldSwitchLiveToRemux({
          stuckRecoveries,
          remuxActive,
          gaveUp: remuxGaveUpRef.current,
        });
      }
      noteLiveSessionStall({
        hlsErrorDetail: "playhead_freeze",
        bufferAheadSec,
        recoveryAction: switching ? "remux" : action,
        playheadStuck: true,
        videoPaused: el.paused,
        msSinceLastPlay:
          lastPlayAtMs === null ? null : Math.round(nowMs - lastPlayAtMs),
        msSinceLastPlaying:
          lastPlayingAtMs === null
            ? null
            : Math.round(nowMs - lastPlayingAtMs),
        documentHidden: document.hidden,
        readyState: el.readyState,
        stuckMs: Math.round(stuckMs),
        secSinceChannelStart:
          Math.round((nowMs - channelStartedAtMs) / 100) / 10,
        secSinceLastDisplayModeChange:
          lastDisplayModeChangeAtMs === null
            ? null
            : Math.round((nowMs - lastDisplayModeChangeAtMs) / 100) / 10,
      });
      scheduleRecoveryFollowup(el.currentTime);
      if (switching) {
        onRemuxBudget();
        return;
      }
      if (action === "reinit") {
        onReinit();
        state = {
          ...initialTvLiveFreezeWatchState(),
          reinitCount: next.reinitCount,
          lastRecoveryAtMs: performance.now(),
        };
        return;
      }
      applyTvLiveFreezeAction(action, hlsRef.current, el);
    }, LIVE_FREEZE_TICK_MS);

    return () => {
      window.clearInterval(id);
      clearRecoveryFollowup("unknown");
      video?.removeEventListener("play", onPlay);
      video?.removeEventListener("playing", onPlaying);
      document.removeEventListener("fullscreenchange", markDisplayModeChange);
      video?.removeEventListener("enterpictureinpicture", markDisplayModeChange);
      video?.removeEventListener("leavepictureinpicture", markDisplayModeChange);
    };
  }, [
    open,
    isLive,
    startupWatch,
    channelId,
    videoRef,
    hlsRef,
    remuxActive,
    remuxGaveUpRef,
    onReinit,
    onRemuxBudget,
  ]);
}