/**
 * M3U TVG country signals: tvg-country normalization and tvg-id suffix parsing.
 */

import {
  normalizeIsoCountryCode,
  TVG_ID_REJECT_SUFFIX,
} from "@/lib/iso-country-tv-region";

export type ChannelCountrySignals = {
  tvgCountry?: string | null;
  tvgId?: string | null;
  groupTitle?: string | null;
  channelName?: string | null;
};

/**
 * Read a country suffix from a tvg-id (iptv-org, provider ids, …).
 * Rejects quality tokens (HD, SD, …) and ambiguous `la` unless it is the only
 * candidate segment.
 */
export function countryFromTvgId(tvgId: string | null | undefined): string | null {
  if (!tvgId?.trim()) return null;
  let id = tvgId.trim();
  const at = id.indexOf("@");
  if (at > 0) id = id.slice(0, at);

  const parts = id.split(/[.\-_]+/).filter((p) => p.length > 0);
  const candidates: string[] = [];
  for (let i = parts.length - 1; i >= 0; i--) {
    const seg = parts[i]!.toUpperCase();
    if (seg.length !== 2) continue;
    candidates.push(seg);
  }
  if (!candidates.length) return null;

  const laOnly =
    candidates.length === 1 && candidates[0] === "LA";
  const hasNonCountryToken = parts.some(
    (p) => p.length !== 2 && p.length > 0
  );

  for (const seg of candidates) {
    if (TVG_ID_REJECT_SUFFIX.has(seg) && !(seg === "LA" && laOnly)) continue;
    if (seg === "LA" && (!laOnly || hasNonCountryToken)) continue;
    const norm = normalizeIsoCountryCode(seg);
    if (norm) return norm;
  }
  return null;
}

export function normalizeTvgCountryAttr(
  raw: string | null | undefined
): string | null {
  return normalizeIsoCountryCode(raw);
}

export function channelCountrySignalsFromStream(
  stream: {
    name: string;
    epg_channel_id?: string;
    m3u_tvg_country?: string;
  },
  categoryName: string
): ChannelCountrySignals {
  return {
    tvgCountry: stream.m3u_tvg_country,
    tvgId: stream.epg_channel_id,
    groupTitle: categoryName,
    channelName: stream.name,
  };
}