/**
 * ISO 3166-1 alpha-2 → Live TV continent region.
 *
 * Primary source: {@link COUNTRY_ROWS} in country-region-table.ts (IPTV-oriented
 * groupings). Supplemental rows cover ISO codes that appear in playlists but are
 * not spelled out in the provider vocabulary table.
 */

import type { TvRegion } from "@/lib/geo-continent";
import { COUNTRY_ROWS } from "@/lib/country-region-table";

export type CountryTvRegion = TvRegion | "Other";

const fromRows = (): Record<string, CountryTvRegion> => {
  const out: Record<string, CountryTvRegion> = {};
  for (const row of COUNTRY_ROWS) {
    if (row.key.length !== 2 || row.key === "EU") continue;
    if (row.region === "Other") continue;
    out[row.key] = row.region;
  }
  return out;
};

/** ISO-2 codes not yet in {@link COUNTRY_ROWS} but common in IPTV / tvg-country. */
const SUPPLEMENTAL_ISO_TO_REGION: Record<string, CountryTvRegion> = {
  AD: "Europe",
  AO: "Africa",
  AW: "Latin America",
  AX: "Europe",
  BZ: "Latin America",
  BH: "Middle East",
  BJ: "Africa",
  BN: "Asia",
  BQ: "Latin America",
  BS: "Latin America",
  BT: "Asia",
  BW: "Africa",
  BY: "Europe",
  CC: "Oceania",
  CD: "Africa",
  CF: "Africa",
  CG: "Africa",
  CK: "Oceania",
  CV: "Africa",
  CW: "Latin America",
  CX: "Oceania",
  DJ: "Africa",
  DM: "Latin America",
  ER: "Africa",
  FK: "Latin America",
  FM: "Oceania",
  FO: "Europe",
  GA: "Africa",
  GD: "Latin America",
  GF: "Latin America",
  GG: "Europe",
  GI: "Europe",
  GM: "Africa",
  GN: "Africa",
  GP: "Latin America",
  GQ: "Africa",
  GS: "Latin America",
  GU: "Oceania",
  GW: "Africa",
  HM: "Oceania",
  IM: "Europe",
  IO: "Asia",
  JE: "Europe",
  KI: "Oceania",
  KM: "Africa",
  KN: "Latin America",
  KP: "Asia",
  LC: "Latin America",
  LI: "Europe",
  LR: "Africa",
  LS: "Africa",
  MC: "Europe",
  MF: "Latin America",
  MH: "Oceania",
  ML: "Africa",
  MP: "Oceania",
  MQ: "Latin America",
  MR: "Africa",
  MS: "Latin America",
  MU: "Africa",
  MV: "Asia",
  MW: "Africa",
  NA: "Africa",
  NC: "Oceania",
  NE: "Africa",
  NF: "Oceania",
  NR: "Oceania",
  NU: "Oceania",
  PF: "Oceania",
  PM: "North America",
  PN: "Oceania",
  PW: "Oceania",
  RE: "Africa",
  SH: "Africa",
  SJ: "Europe",
  SL: "Africa",
  SM: "Europe",
  ST: "Africa",
  SX: "Latin America",
  SZ: "Africa",
  TC: "Latin America",
  TD: "Africa",
  TF: "Africa",
  TK: "Oceania",
  TL: "Asia",
  TO: "Oceania",
  TV: "Oceania",
  VA: "Europe",
  VC: "Latin America",
  VG: "Latin America",
  VI: "Latin America",
  VU: "Oceania",
  WF: "Oceania",
  YT: "Africa",
  ZW: "Africa",
};

export const ISO_TO_TV_REGION: Record<string, CountryTvRegion> = {
  ...fromRows(),
  ...SUPPLEMENTAL_ISO_TO_REGION,
};

export function tvRegionForIsoCountry(
  iso: string | null | undefined
): CountryTvRegion | null {
  if (!iso?.trim()) return null;
  const code = iso.trim().toUpperCase();
  if (code.length !== 2) return null;
  return ISO_TO_TV_REGION[code] ?? "Other";
}

export function tvRegionForIsoCountryStrict(
  iso: string | null | undefined
): TvRegion | null {
  const r = tvRegionForIsoCountry(iso);
  if (!r || r === "Other") return null;
  return r;
}