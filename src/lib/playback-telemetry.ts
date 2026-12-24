import * as Sentry from "@sentry/nextjs";
import {
  LiveSessionHealthTracker,
  detectLiveDeviceClass,
  type LiveSessionEvent,
  type LiveSessionNote,
  type LiveStallRecoveryOutcome,
} from "@/lib/live-session-health";
import { TV_LIVE_PLAYHEAD_EPS_SEC } from "@/lib/live-tv-freeze-recovery";

export type PlaybackBreadcrumbEvent =
  | "stall_soft_recover"
  | "try_again_soft"
  | "try_again_full"
  | "playback_error"
  | "manifest_parsed"
  | "tv_live_freeze_gentle"
  | "tv_live_freeze_soft"
  | "tv_live_freeze_reinit"
  | "tv_live_freeze_play"
  | "tv_live_freeze_media"
  | "tv_live_freeze_reload"
  | "live_mpegts_start"
  | "live_mpegts_fallback";

export const LIVE_STALL_RECOVERY_FOLLOWUP_MS = 5_000;

/** Lightweight playback trail for Sentry — no credentials or raw upstream URLs. */
export function playbackBreadcrumb(
  event: PlaybackBreadcrumbEvent,
  data?: Record<string, string | number | boolean | null | undefined>
): void {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()) return;
  try {
    Sentry.addBreadcrumb({
      category: "playback",
      message: event,
      level: event === "playback_error" ? "warning" : "info",
      data: data ?? {},
    });
  } catch {
    /* noop */
  }
}

let liveSession: LiveSessionHealthTracker | null = null;
let recoveryFollowupTimer: number | null = null;
let recoveryFollowupEpoch = 0;
let pagehideHookInstalled = false;

function emitLiveSessionEvent(event: LiveSessionEvent): void {
  if (!process.env.NEXT_PUBLIC_SENTRY_DSN?.trim()) return;
  try {
    Sentry.captureMessage(event.message, {
      level: event.level,
      fingerprint: event.fingerprint,
      tags: event.tags,
      extra: event.extra,
    });
  } catch {
    /* noop */
  }
}

function clearRecoveryFollowupTimer(): void {
  if (recoveryFollowupTimer === null) return;
  globalThis.clearTimeout(recoveryFollowupTimer);
  recoveryFollowupTimer = null;
}

function playheadMovedSince(
  baselineCurrentTime: number,
  currentTime: number | null
): LiveStallRecoveryOutcome {
  if (currentTime === null) return "unknown";
  return currentTime - baselineCurrentTime > TV_LIVE_PLAYHEAD_EPS_SEC
    ? "recovered"
    : "not_recovered";
}

function emitDeferredStallOutcome(outcome: LiveStallRecoveryOutcome): void {
  clearRecoveryFollowupTimer();
  const event = liveSession?.flushDeferredStall(outcome);
  if (event) emitLiveSessionEvent(event);
}

export function flushLivePlayheadFreezeStallFollowup(): void {
  recoveryFollowupEpoch += 1;
  clearRecoveryFollowupTimer();
  if (liveSession?.hasDeferredStall()) {
    emitDeferredStallOutcome("unknown");
  }
}

function installPagehideFlush(): void {
  if (pagehideHookInstalled || typeof window === "undefined") return;
  pagehideHookInstalled = true;
  window.addEventListener("pagehide", () => {
    flushLivePlayheadFreezeStallFollowup();
  });
}

function currentDeviceClass() {
  if (typeof navigator === "undefined") return "desktop" as const;
  const narrow =
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(max-width: 768px)").matches;
  return detectLiveDeviceClass(navigator.userAgent || "", narrow);
}

/** Starts a live viewing. One stall warning, or a 1% healthy sample on end. */
export function beginLivePlaybackSession(): void {
  liveSession = new LiveSessionHealthTracker(currentDeviceClass());
  recoveryFollowupEpoch += 1;
  clearRecoveryFollowupTimer();
}

/** Explicit stall event. Not an XHR exception, so the fetch ignore list does not drop it. */
export function noteLiveSessionStall(note: LiveSessionNote): void {
  const event = liveSession?.noteStall(note);
  if (event) emitLiveSessionEvent(event);
}

export function noteLivePlayheadFreezeStall(
  note: LiveSessionNote,
  opts: {
    baselineCurrentTime: number;
    readCurrentTime: () => number | null;
  }
): void {
  if (!liveSession?.stagePlayheadFreezeStall(note)) return;
  installPagehideFlush();
  recoveryFollowupEpoch += 1;
  const epoch = recoveryFollowupEpoch;
  const baseline = opts.baselineCurrentTime;
  const readCurrentTime = opts.readCurrentTime;
  clearRecoveryFollowupTimer();
  recoveryFollowupTimer = globalThis.setTimeout(() => {
    if (epoch !== recoveryFollowupEpoch) return;
    recoveryFollowupEpoch += 1;
    recoveryFollowupTimer = null;
    emitDeferredStallOutcome(playheadMovedSince(baseline, readCurrentTime()));
  }, LIVE_STALL_RECOVERY_FOLLOWUP_MS) as unknown as number;
}

/** Call when the live channel closes. Healthy sessions are sampled at 1%. */
export function endLivePlaybackSession(roll = Math.random()): void {
  flushLivePlayheadFreezeStallFollowup();
  const session = liveSession;
  liveSession = null;
  const event = session?.finish(roll);
  if (event) emitLiveSessionEvent(event);
}

/** @internal Reset module state between tests. */
export function __resetPlaybackTelemetryForTests(): void {
  recoveryFollowupEpoch += 1;
  clearRecoveryFollowupTimer();
  liveSession = null;
  pagehideHookInstalled = false;
}