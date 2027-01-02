import "server-only";

import {
  getSiteSettingJson,
  setSiteSettingJson,
} from "@/lib/site-settings";

export const SITE_SETTING_VIDEO_PROVIDERS_OPTIONS =
  "admin_video_providers_options";

export type VideoProvidersSiteOptions = {
  /** Health check cron interval in minutes. */
  healthCheckIntervalMinutes: number;
  /** Extra hostnames allowed to use http:// in templates. */
  httpAllowlistHosts: string[];
};

const DEFAULT: VideoProvidersSiteOptions = {
  healthCheckIntervalMinutes: 5,
  httpAllowlistHosts: ["media.example.internal"],
};

export async function readVideoProvidersSiteOptions(): Promise<VideoProvidersSiteOptions> {
  const row = await getSiteSettingJson<Partial<VideoProvidersSiteOptions>>(
    SITE_SETTING_VIDEO_PROVIDERS_OPTIONS,
    DEFAULT
  );
  const minutes = Number(row.healthCheckIntervalMinutes);
  return {
    healthCheckIntervalMinutes:
      Number.isFinite(minutes) && minutes >= 1 && minutes <= 1440
        ? Math.floor(minutes)
        : DEFAULT.healthCheckIntervalMinutes,
    httpAllowlistHosts: Array.isArray(row.httpAllowlistHosts)
      ? row.httpAllowlistHosts.map((h) => String(h).trim()).filter(Boolean)
      : DEFAULT.httpAllowlistHosts,
  };
}

export async function saveVideoProvidersSiteOptions(
  patch: Partial<VideoProvidersSiteOptions>
): Promise<VideoProvidersSiteOptions> {
  const current = await readVideoProvidersSiteOptions();
  const next: VideoProvidersSiteOptions = {
    ...current,
    ...patch,
    httpAllowlistHosts:
      patch.httpAllowlistHosts ?? current.httpAllowlistHosts,
  };
  await setSiteSettingJson(SITE_SETTING_VIDEO_PROVIDERS_OPTIONS, next);
  return next;
}