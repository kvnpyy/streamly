import "server-only";

import { getSiteSettingJson, setSiteSettingJson } from "@/lib/site-settings";
import { readVideoProvidersSiteOptions } from "@/lib/video-providers/settings";

const LAST_RUN_KEY = "video_providers_health_last_run_at";

export async function readLastProviderHealthRunMs(): Promise<number | null> {
  const row = await getSiteSettingJson<{ at?: number }>(LAST_RUN_KEY, {});
  const at = Number(row.at);
  return Number.isFinite(at) && at > 0 ? at : null;
}

export async function markProviderHealthRunComplete(atMs = Date.now()): Promise<void> {
  await setSiteSettingJson(LAST_RUN_KEY, { at: atMs });
}

export async function providerHealthDue(nowMs = Date.now()): Promise<{
  due: boolean;
  intervalMinutes: number;
  nextRunInMs: number | null;
}> {
  const { healthCheckIntervalMinutes } = await readVideoProvidersSiteOptions();
  const intervalMs = healthCheckIntervalMinutes * 60_000;
  const last = await readLastProviderHealthRunMs();
  if (last == null) {
    return { due: true, intervalMinutes: healthCheckIntervalMinutes, nextRunInMs: 0 };
  }
  const elapsed = nowMs - last;
  if (elapsed >= intervalMs) {
    return { due: true, intervalMinutes: healthCheckIntervalMinutes, nextRunInMs: 0 };
  }
  return {
    due: false,
    intervalMinutes: healthCheckIntervalMinutes,
    nextRunInMs: intervalMs - elapsed,
  };
}