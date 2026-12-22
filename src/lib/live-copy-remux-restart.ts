/** Minimum time ffmpeg must run before a subsequent exit resets the quick-exit counter. */
export const LIVE_REMUX_STABLE_RUN_MS = 15_000;

export const LIVE_REMUX_RESTART_WINDOW_MS = 60_000;
export const LIVE_REMUX_MAX_RESTARTS_IN_WINDOW = 8;

export const LIVE_REMUX_BASE_BACKOFF_MS = 1_000;
export const LIVE_REMUX_MAX_BACKOFF_MS = 30_000;

export const LIVE_REMUX_EXHAUSTED_RETRY_AFTER_SEC = 15;

export type LiveRemuxRestartDecision =
  | { action: "spawn"; backoffMs: 0 }
  | { action: "wait"; backoffMs: number }
  | { action: "exhausted" };

export function trimRestartTimestamps(
  timestamps: number[],
  nowMs: number,
  windowMs: number = LIVE_REMUX_RESTART_WINDOW_MS
): number[] {
  return timestamps.filter((t) => nowMs - t < windowMs);
}

export function liveRemuxBackoffMs(consecutiveQuickExits: number): number {
  if (consecutiveQuickExits <= 0) return 0;
  const exponent = Math.min(4, consecutiveQuickExits - 1);
  return Math.min(
    LIVE_REMUX_MAX_BACKOFF_MS,
    LIVE_REMUX_BASE_BACKOFF_MS * 2 ** exponent
  );
}

export function decideLiveRemuxRestart(opts: {
  nowMs: number;
  lastExitAtMs: number;
  consecutiveQuickExits: number;
  restartTimestamps: number[];
}): LiveRemuxRestartDecision {
  const recent = trimRestartTimestamps(opts.restartTimestamps, opts.nowMs);
  if (recent.length >= LIVE_REMUX_MAX_RESTARTS_IN_WINDOW) {
    return { action: "exhausted" };
  }
  const backoffMs = liveRemuxBackoffMs(opts.consecutiveQuickExits);
  if (opts.lastExitAtMs > 0 && opts.nowMs - opts.lastExitAtMs < backoffMs) {
    return {
      action: "wait",
      backoffMs: backoffMs - (opts.nowMs - opts.lastExitAtMs),
    };
  }
  return { action: "spawn", backoffMs: 0 };
}

export function recordLiveRemuxProcessExit(opts: {
  procStartedAtMs: number;
  exitAtMs: number;
  consecutiveQuickExits: number;
  restartTimestamps: number[];
}): { consecutiveQuickExits: number; restartTimestamps: number[] } {
  const runMs = opts.exitAtMs - opts.procStartedAtMs;
  if (runMs >= LIVE_REMUX_STABLE_RUN_MS) {
    return { consecutiveQuickExits: 0, restartTimestamps: [] };
  }
  return {
    consecutiveQuickExits: opts.consecutiveQuickExits + 1,
    restartTimestamps: opts.restartTimestamps,
  };
}

export function redactUrlForRemuxLog(raw: string): string {
  try {
    const u = new URL(raw);
    u.username = "";
    u.password = "";
    u.search = "";
    return `${u.origin}${u.pathname}`;
  } catch {
    return "[invalid-url]";
  }
}