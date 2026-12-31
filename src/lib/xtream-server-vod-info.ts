import "server-only";

import { xtream } from "@/lib/xtream";
import type { SeriesInfo, VodInfo } from "@/lib/xtream-types";
import type { XtreamCredentials } from "@/lib/xtream-types";

export async function fetchVodInfoOnServer(
  creds: XtreamCredentials,
  vodId: number
): Promise<VodInfo | null> {
  try {
    return await xtream.vodInfo(creds, vodId);
  } catch {
    return null;
  }
}

export async function fetchSeriesInfoOnServer(
  creds: XtreamCredentials,
  seriesId: number
): Promise<SeriesInfo | null> {
  try {
    return await xtream.seriesInfo(creds, seriesId);
  } catch {
    return null;
  }
}