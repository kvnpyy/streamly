import "server-only";

import {
  getSiteSettingJson,
  setSiteSettingJson,
} from "@/lib/site-settings";

export const SITE_SETTING_STREAM_SOURCES_OPTIONS =
  "admin_stream_sources_options";

export type StreamSourcesSiteOptions = {
  iptvFallbackEnabled: boolean;
};

const DEFAULT_OPTIONS: StreamSourcesSiteOptions = {
  iptvFallbackEnabled: true,
};

export async function readStreamSourcesSiteOptions(): Promise<StreamSourcesSiteOptions> {
  const row = await getSiteSettingJson<StreamSourcesSiteOptions>(
    SITE_SETTING_STREAM_SOURCES_OPTIONS,
    DEFAULT_OPTIONS
  );
  return {
    iptvFallbackEnabled:
      row.iptvFallbackEnabled !== false,
  };
}

export async function saveStreamSourcesSiteOptions(
  patch: Partial<StreamSourcesSiteOptions>
): Promise<StreamSourcesSiteOptions> {
  const current = await readStreamSourcesSiteOptions();
  const next = { ...current, ...patch };
  await setSiteSettingJson(SITE_SETTING_STREAM_SOURCES_OPTIONS, next);
  return next;
}