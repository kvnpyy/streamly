/**
 * Live TV "channels with guide" filter — UX default for smoother playback.
 */

import { isEpgTitleCacheFresh } from "@/lib/epg-cache-fresh";
import {
  iptvOrgChannelHasPublishedGuide,
  resolveIptvOrgChannel,
} from "@/lib/iptv-org-epg-index";
import type { EpgTitleCacheRow } from "@/lib/epg-cache-fresh";
import type { LiveStream } from "@/lib/xtream-types";

const GUIDE_HORIZON_SEC = 24 * 60 * 60;

export function channelHasGuideInNext24h(
  stream: LiveStream,
  nowSec: number,
  cached?: EpgTitleCacheRow | null
): boolean {
  if (stream.epg_channel_id?.trim()) return true;

  if (cached && isEpgTitleCacheFresh(cached, Date.now(), undefined, nowSec)) {
    if (cached.endSec != null && cached.endSec > nowSec) return true;
    if (cached.title?.trim()) return true;
  }

  const org = resolveIptvOrgChannel({
    epgChannelId: stream.epg_channel_id,
    rawName: stream.name,
    countryCode: null,
  });
  if (org && iptvOrgChannelHasPublishedGuide(org.channelId)) return true;

  return false;
}

export function filterLiveStreamsForGuideCoverage(
  streams: LiveStream[],
  showAllChannels: boolean,
  readCache: (streamId: number) => EpgTitleCacheRow | null,
  nowSec = Math.floor(Date.now() / 1000)
): LiveStream[] {
  if (showAllChannels) return streams;
  return streams.filter((s) =>
    channelHasGuideInNext24h(s, nowSec, readCache(s.stream_id))
  );
}

export function guideHorizonSec(): number {
  return GUIDE_HORIZON_SEC;
}