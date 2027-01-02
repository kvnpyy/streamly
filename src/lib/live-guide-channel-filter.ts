/**
 * Live TV "channels with guide" filter — UX default for smoother playback.
 */

import { isEpgTitleCacheFresh } from "@/lib/epg-cache-fresh";
import { parseChannelMeta } from "@/lib/channel-meta";
import { getStreamCountryIso } from "@/lib/geo-continent";
import {
  iptvOrgChannelHasPublishedGuide,
  resolveIptvOrgChannel,
} from "@/lib/iptv-org-epg-index";
import type { LiveShelfMeta } from "@/lib/live-category-shelf";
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

  const countryCode =
    getStreamCountryIso(stream.name) ??
    parseChannelMeta(stream.name).countryCode ??
    null;
  const org = resolveIptvOrgChannel({
    epgChannelId: stream.epg_channel_id,
    rawName: stream.name,
    countryCode,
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

/** Apply guide-only rules to shelf rows (preview tiles). */
export function filterLiveShelvesForGuideCoverage(
  shelves: LiveShelfMeta[],
  showAllChannels: boolean,
  readCache: (streamId: number) => EpgTitleCacheRow | null,
  nowSec = Math.floor(Date.now() / 1000)
): LiveShelfMeta[] {
  if (showAllChannels) return shelves;
  const out: LiveShelfMeta[] = [];
  for (const shelf of shelves) {
    const preview = filterLiveStreamsForGuideCoverage(
      shelf.preview,
      false,
      readCache,
      nowSec
    );
    if (!preview.length) continue;
    out.push({
      ...shelf,
      preview,
      total: Math.min(shelf.total, preview.length),
    });
  }
  return out;
}