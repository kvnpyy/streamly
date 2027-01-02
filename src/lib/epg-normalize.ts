/**
 * Channel name normalization for EPG + iptv-org matching.
 * Kept in sync with scripts/build-iptv-org-epg-index.mjs.
 */

const QUALITY_RE =
  /\b(4k|uhd|fhd|fullhd|hevc|h\.?265|hd\+?|hd|sd)\b/gi;
const TIMESHIFT_RE =
  /\b(timeshift|ts|delay|catch\s*up|catchup|replay)\b/gi;

/** Strip pipe-wrapped country tags at the start ("|UK|", "| US |"). */
const LEADING_PIPE_COUNTRY_RE = /^\s*\|?\s*[a-z]{2,3}\s*\|+\s*/g;

/** Normalise a channel name for fuzzy matching against XMLTV / iptv-org. */
export function normalizeChannelName(input: string): string {
  return (input || "")
    .toLowerCase()
    .replace(/^\s*[\[\(][^\]\)]+[\]\)]\s*/g, " ")
    .replace(LEADING_PIPE_COUNTRY_RE, " ")
    .replace(/^\s*[a-z]{2,3}\s*[-–|:]\s*/g, " ")
    .replace(/\s*\+\s*1\b/gi, " ")
    .replace(QUALITY_RE, " ")
    .replace(TIMESHIFT_RE, " ")
    .replace(/\beastern\b/gi, "east")
    .replace(/\bwestern\b/gi, "west")
    .replace(/\bnortheastern\b/gi, "northeast")
    .replace(/\bnorthwestern\b/gi, "northwest")
    .replace(/\bsoutheastern\b/gi, "southeast")
    .replace(/\bsouthwestern\b/gi, "southwest")
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export type EpgMatchInput = {
  rawName: string;
  /** M3U / XMLTV tvg-id when present. */
  tvgId?: string | null;
  /** Provider epg_channel_id (often matches XMLTV channel id). */
  epgChannelId?: string | null;
  /** ISO-2 country hint from category / parser. */
  countryCode?: string | null;
};