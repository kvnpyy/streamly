/**
 * Server-only fallback EPG sourced from public XMLTV (epg.pw).
 *
 * Uses iptv-org channel ids (tvg-id / epg_channel_id) when available, then
 * fuzzy name match. Country files stream through a bounded incremental parser.
 */

import {
  matchChannelToXmltv,
  normalizeChannelName,
  type EpgLookupContext,
} from "@/lib/epg-channel-match";
import { resolveIptvOrgChannel } from "@/lib/iptv-org-epg-index";
import {
  parseXmltvChunk,
  parseXmltvStream,
  type XmltvCountryIndex,
  type XmltvProgramme,
} from "@/lib/xmltv-stream-parse";

export { normalizeChannelName };

const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const FETCH_TIMEOUT_MS = 90_000;

export type ExternalProgramme = XmltvProgramme;
export type CountryIndex = XmltvCountryIndex;

const cache = new Map<string, CountryIndex>();
const inflight = new Map<string, Promise<CountryIndex>>();

async function downloadCountry(country: string): Promise<CountryIndex> {
  const cc = country.toUpperCase();
  const url = `https://epg.pw/xmltv/epg_${cc}.xml`;
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: "GET",
      cache: "no-store",
      signal: ctrl.signal,
      headers: { "User-Agent": "iptv-stream/1.0 (+self-hosted)" },
    });
    if (!res.ok) {
      throw new Error(`epg.pw returned ${res.status} for ${cc}`);
    }
    if (!res.body) {
      const text = await res.text();
      const index = {
        country: cc,
        loadedAt: Date.now(),
        byName: new Map(),
        byChannelId: new Map(),
        programmes: new Map(),
        size: 0,
      } satisfies CountryIndex;
      parseXmltvChunk(index, text);
      return index;
    }
    return parseXmltvStream(res.body, cc);
  } finally {
    clearTimeout(timeout);
  }
}

export async function getCountryIndex(
  country: string
): Promise<CountryIndex | null> {
  const cc = (country || "").toUpperCase().trim();
  if (!cc) return null;
  if (!/^[A-Z]{2,3}$/.test(cc)) return null;

  const hit = cache.get(cc);
  if (hit && Date.now() - hit.loadedAt < CACHE_TTL_MS) return hit;

  const existing = inflight.get(cc);
  if (existing) return existing;

  const promise = downloadCountry(cc)
    .then((index) => {
      cache.set(cc, index);
      return index;
    })
    .finally(() => {
      inflight.delete(cc);
    });
  inflight.set(cc, promise);

  if (hit) return hit;
  return promise.catch(() => null);
}

export type LookupResult = {
  programmes: ExternalProgramme[];
  matchedName: string | null;
  source: "iptv-org-epg-pw" | "iptv-org-id";
};

/** Pick the best ISO country for epg.pw when the caller omitted one. */
export function resolveExternalEpgCountry(
  rawName: string,
  countryCode?: string | null,
  tvgId?: string | null,
  epgChannelId?: string | null
): string | null {
  const cc = (countryCode || "").toUpperCase().trim();
  if (cc) return cc;
  const org = resolveIptvOrgChannel({
    tvgId,
    epgChannelId,
    rawName,
    countryCode: null,
  });
  return org?.country ?? null;
}

export function lookupChannel(
  index: CountryIndex,
  rawName: string,
  fromUnix: number,
  toUnix: number,
  limit = 8,
  ctx?: EpgLookupContext
): LookupResult {
  const result = matchChannelToXmltv(
    index,
    rawName,
    fromUnix,
    toUnix,
    limit,
    ctx
  );
  return {
    programmes: result.programmes,
    matchedName: result.matchedName,
    source: result.source,
  };
}

/** Parse inline XMLTV text (tests + benchmarks). */
export function buildCountryIndexFromXml(
  text: string,
  country: string
): CountryIndex {
  const index = {
    country: country.toUpperCase(),
    loadedAt: Date.now(),
    byName: new Map<string, string[]>(),
    byChannelId: new Map<string, string>(),
    programmes: new Map<string, ExternalProgramme[]>(),
    size: 0,
  } satisfies CountryIndex;
  parseXmltvChunk(index, text);
  return index;
}