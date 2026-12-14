"use client";

import { getVisibleCategoryIds } from "@/lib/category-visibility";
import {
  encodeLiveVisibilityParam,
  LIVE_VISIBILITY_PARAM,
  liveVisibilityKey,
} from "@/lib/live-visibility-scope";
import { browseAccountKey, usePrefs } from "@/store/preferences";

type CredsLike = { server: string; username: string };

/** Live categories this account chose to show (undefined = all), read at call time. */
export function getLiveVisibleIdsFor(creds: CredsLike): string[] | undefined {
  const prefs = usePrefs.getState().browseByAccount[browseAccountKey(creds)];
  return getVisibleCategoryIds(prefs, "live");
}

/** Query-key token for the account's current Live picks ("" when showing everything). */
export function liveVisibilityKeyFor(creds: CredsLike): string {
  return liveVisibilityKey(getLiveVisibleIdsFor(creds));
}

/** Add the "vis" param to a catalog URL when the account limits its Live categories. */
export function applyLiveVisibility(url: URL, creds: CredsLike): void {
  const param = encodeLiveVisibilityParam(getLiveVisibleIdsFor(creds));
  if (param) url.searchParams.set(LIVE_VISIBILITY_PARAM, param);
}
