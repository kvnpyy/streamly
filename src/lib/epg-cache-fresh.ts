import { EPG_CACHE_TTL_MS } from "@/lib/epg-constants";

export type EpgTitleCacheRow = {
  title: string;
  at: number;
  endSec?: number;
};

/** True while the programme may still be on air (or TTL not exceeded without an end). */
export function isEpgTitleCacheFresh(
  entry: EpgTitleCacheRow,
  nowMs = Date.now(),
  ttlMs = EPG_CACHE_TTL_MS,
  nowSec = Math.floor(nowMs / 1000)
): boolean {
  if (entry.endSec != null && Number.isFinite(entry.endSec)) {
    return nowSec < entry.endSec;
  }
  return nowMs - entry.at <= ttlMs;
}