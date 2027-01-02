export const UPTIME_WINDOW_MAX = 288;

export type UptimeWindow = {
  ring: string;
  successCount: number;
  windowCount: number;
};

export function uptimePercentage(window: UptimeWindow): number {
  if (window.windowCount <= 0) return 100;
  return Math.round((window.successCount / window.windowCount) * 1000) / 10;
}

export function recordUptimeOutcome(
  window: UptimeWindow,
  ok: boolean,
  maxWindow = UPTIME_WINDOW_MAX
): UptimeWindow {
  const bit = ok ? "1" : "0";
  let { ring, successCount, windowCount } = window;
  if (windowCount < maxWindow) {
    windowCount += 1;
    ring = ring + bit;
    if (ok) successCount += 1;
    return { ring, successCount, windowCount };
  }
  const oldest = ring.charAt(0);
  ring = ring.slice(1) + bit;
  if (oldest === "1") successCount -= 1;
  if (ok) successCount += 1;
  return { ring, successCount, windowCount };
}