/**
 * Resolve an ISO 3166-1 alpha-2 country for a live channel or M3U group.
 *
 * Priority: explicit `tvg-country` → suffix on `tvg-id` / `epg_channel_id` →
 * group-title / display name parsing (same signals as the category classifier).
 */

import { classifyCategory } from "@/lib/category-classifier";
import {
  getCategoryCountryIso,
  getStreamCountryIso,
} from "@/lib/geo-continent";

export type ChannelCountrySignals = {
  tvgCountry?: string | null;
  tvgId?: string | null;
  groupTitle?: string | null;
  channelName?: string | null;
};

const TVG_ID_COUNTRY_SUFFIX =
  /[.\-_]([a-z]{2})(?:[.\-_]|$)/i;

function normalizeTvgCountry(raw: string | null | undefined): string | null {
  if (!raw?.trim()) return null;
  const t = raw.trim().toUpperCase();
  if (/^[A-Z]{2}$/.test(t)) return t;
  if (/^[A-Z]{3}$/.test(t)) {
    // Common alpha-3 in some playlists (USA → US).
    if (t === "USA") return "US";
    if (t === "GBR" || t === "ENG") return "GB";
    if (t === "CAN") return "CA";
  }
  return null;
}

function countryFromTvgId(tvgId: string | null | undefined): string | null {
  if (!tvgId?.trim()) return null;
  const id = tvgId.trim();
  const m = id.match(TVG_ID_COUNTRY_SUFFIX);
  if (m?.[1]) return m[1].toUpperCase();
  const tail = id.match(/([a-z]{2})$/i);
  if (tail?.[1] && tail[1].length === 2) return tail[1].toUpperCase();
  return null;
}

/**
 * Best-effort ISO-2 for one channel row. Returns null when no geographic signal.
 */
export function resolveChannelCountryIso(
  signals: ChannelCountrySignals
): string | null {
  const fromAttr = normalizeTvgCountry(signals.tvgCountry);
  if (fromAttr) return fromAttr;

  const fromId = countryFromTvgId(signals.tvgId);
  if (fromId) return fromId;

  const group = signals.groupTitle?.trim();
  if (group) {
    const fromGroup = getCategoryCountryIso(group);
    if (fromGroup) return fromGroup;
    const cls = classifyCategory(group);
    if (cls.countryKey && cls.countryKey.length === 2) return cls.countryKey;
  }

  const name = signals.channelName?.trim();
  if (name) {
    const fromName = getStreamCountryIso(name);
    if (fromName) return fromName;
  }

  return null;
}

/** ISO-2 from a category / group-title string only. */
export function resolveCategoryCountryIso(categoryName: string): string | null {
  return resolveChannelCountryIso({ groupTitle: categoryName });
}

export { isNonGeographicLiveCategory } from "@/lib/geo-continent";