/**
 * Compact iptv-org channel index (channels with published EPG guides).
 * Built by scripts/build-iptv-org-epg-index.mjs — refresh when matching drifts.
 */

import indexJson from "@/data/iptv-org-epg-index.json";
import { normalizeChannelName } from "@/lib/epg-normalize";

export type IptvOrgChannelRow = {
  c: string;
  n: string;
  a?: string[];
};

export type IptvOrgEpgIndex = {
  v: number;
  builtAt: string;
  guideChannelCount: number;
  indexedChannelCount: number;
  byId: Record<string, IptvOrgChannelRow>;
  byCountryName: Record<string, Record<string, string[]>>;
};

const INDEX = indexJson as IptvOrgEpgIndex;

export function getIptvOrgEpgIndex(): IptvOrgEpgIndex {
  return INDEX;
}

export type IptvOrgResolveResult = {
  channelId: string;
  country: string;
  displayName: string;
  matchedBy: "tvg-id" | "epg-id" | "name";
};

function normId(id: string): string {
  return id.trim();
}

/**
 * Resolve a playlist row to an iptv-org channel id when we have guide coverage.
 */
export function resolveIptvOrgChannel(opts: {
  tvgId?: string | null;
  epgChannelId?: string | null;
  rawName: string;
  countryCode?: string | null;
}): IptvOrgResolveResult | null {
  const { byId, byCountryName } = INDEX;
  const tryId = (id: string, matchedBy: "tvg-id" | "epg-id"): IptvOrgResolveResult | null => {
    const key = normId(id);
    if (!key) return null;
    const row = byId[key];
    if (!row) return null;
    return {
      channelId: key,
      country: row.c,
      displayName: row.n,
      matchedBy,
    };
  };

  const fromTvg = opts.tvgId ? tryId(opts.tvgId, "tvg-id") : null;
  if (fromTvg) return fromTvg;

  const fromEpg = opts.epgChannelId ? tryId(opts.epgChannelId, "epg-id") : null;
  if (fromEpg) return fromEpg;

  const cc = (opts.countryCode || "").toUpperCase().trim();
  const norm = normalizeChannelName(opts.rawName);
  if (!norm || norm.length < 2) return null;

  const countries = cc ? [cc] : Object.keys(byCountryName);
  for (const country of countries) {
    const bucket = byCountryName[country];
    if (!bucket) continue;
    const ids = bucket[norm];
    if (ids?.length) {
      const id = ids[0]!;
      const row = byId[id];
      if (row) {
        return {
          channelId: id,
          country: row.c,
          displayName: row.n,
          matchedBy: "name",
        };
      }
    }
  }

  return null;
}

export function iptvOrgChannelHasPublishedGuide(channelId: string): boolean {
  return Boolean(INDEX.byId[channelId]);
}