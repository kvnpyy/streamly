/**
 * ISO 3166-1 alpha-2 → Live TV continent region (complete catalog).
 */

import type { TvRegion } from "@/lib/geo-continent";
import {
  ISO_3166_ALPHA2_CODES,
  ISO_3166_CATALOG,
  type Iso3166TvRegion,
} from "@/lib/iso-3166-catalog";
import { COUNTRY_ROWS } from "@/lib/country-region-table";

export type CountryTvRegion = TvRegion | "Other";

function isoCatalogToMap(): Record<string, CountryTvRegion> {
  const out: Record<string, CountryTvRegion> = {};
  for (const code of ISO_3166_ALPHA2_CODES) {
    const entry = ISO_3166_CATALOG[code];
    if (!entry) continue;
    out[code] = entry.region === "Other" ? "Other" : entry.region;
  }
  // IPTV panel overrides where the playlist vocabulary disagrees with UN M49.
  for (const row of COUNTRY_ROWS) {
    if (row.key.length !== 2 || row.key === "EU") continue;
    if (row.region === "Other") continue;
    if (!out[row.key]) continue;
    out[row.key] = row.region;
  }
  return out;
}

export const ISO_TO_TV_REGION: Record<string, CountryTvRegion> =
  isoCatalogToMap();

export const TVG_COUNTRY_ALIASES: Record<string, string> = {
  UK: "GB",
  ENG: "GB",
  USA: "US",
  CAN: "CA",
  GBR: "GB",
  AUS: "AU",
  NAM: "NA",
};

export const TVG_ID_REJECT_SUFFIX = new Set([
  "HD",
  "SD",
  "FHD",
  "UHD",
  "4K",
  "8K",
  "HEVC",
  "H264",
  "H265",
  "RAW",
  "VIP",
  "PPV",
  "NR",
  "TV",
  "FM",
  "AM",
  "LA",
]);

export function isKnownIsoCountryCode(code: string): boolean {
  const u = code.trim().toUpperCase();
  if (u.length !== 2) return false;
  return ISO_TO_TV_REGION[u] !== undefined;
}

export function normalizeIsoCountryCode(
  raw: string | null | undefined
): string | null {
  if (!raw?.trim()) return null;
  const t = raw.trim().toUpperCase();
  const aliased = TVG_COUNTRY_ALIASES[t] ?? t;
  if (aliased.length === 2 && isKnownIsoCountryCode(aliased)) return aliased;
  if (aliased.length === 3) {
    for (const code of ISO_3166_ALPHA2_CODES) {
      const name = ISO_3166_CATALOG[code]?.name.toUpperCase();
      if (name && name.startsWith(t)) return code;
    }
  }
  return null;
}

export function tvRegionForIsoCountry(
  iso: string | null | undefined
): CountryTvRegion | null {
  const code = normalizeIsoCountryCode(iso);
  if (!code) return null;
  return ISO_TO_TV_REGION[code] ?? "Other";
}

export function tvRegionForIsoCountryStrict(
  iso: string | null | undefined
): TvRegion | null {
  const r = tvRegionForIsoCountry(iso);
  if (!r || r === "Other") return null;
  return r;
}

export function iso3166CatalogCoversEveryAlpha2(): boolean {
  return ISO_3166_ALPHA2_CODES.every(
    (code) => ISO_TO_TV_REGION[code] !== undefined
  );
}