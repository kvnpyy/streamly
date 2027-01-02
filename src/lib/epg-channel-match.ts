/**
 * Shared EPG channel matching against a parsed XMLTV country index.
 */

import { normalizeChannelName } from "@/lib/epg-normalize";
import { resolveIptvOrgChannel } from "@/lib/iptv-org-epg-index";
import type { XmltvCountryIndex, XmltvProgramme } from "@/lib/xmltv-stream-parse";
import { programmesForChannel } from "@/lib/xmltv-stream-parse";

export type EpgLookupContext = {
  tvgId?: string | null;
  epgChannelId?: string | null;
  countryCode?: string | null;
};

export type EpgMatchResult = {
  programmes: XmltvProgramme[];
  matchedName: string | null;
  matchedChannelId: string | null;
  source: "iptv-org-id" | "iptv-org-epg-pw";
};

const GENERIC_SUFFIX_TOKENS = new Set([
  "channel",
  "network",
  "tv",
  "the",
  "hq",
  "live",
  "now",
  "plus",
  "pro",
  "international",
  "global",
  "world",
  "studios",
  "official",
]);

const FEED_LOOKUP_VARIANT_RE =
  /\b(east|west|north|south|northeast|northwest|southeast|southwest|national|local|main|feed|xl|extra|prime|dt|cable|sat|sub|alternate|alt)\b/gi;

function tokenPresentAsWord(candidate: string, token: string): boolean {
  if (token.length < 2) return false;
  const esc = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|[^a-z0-9])${esc}([^a-z0-9]|$)`).test(candidate);
}

function collectNormVariants(norm: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (s: string) => {
    const t = s.trim();
    if (!t || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };
  add(norm);
  add(norm.replace(/\b([a-z])\s+([a-z])\b/g, "$1$2"));
  return out;
}

function externalLookupNameVariants(norm: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (s: string) => {
    const t = s.replace(/\s+/g, " ").trim();
    if (t.length < 2 || seen.has(t)) return;
    seen.add(t);
    out.push(t);
  };
  add(norm);
  add(norm.replace(/\beast\b/gi, "eastern").replace(/\s+/g, " ").trim());
  add(norm.replace(/\bwest\b/gi, "western").replace(/\s+/g, " ").trim());
  add(norm.replace(FEED_LOOKUP_VARIANT_RE, " ").replace(/\s+/g, " ").trim());
  add(
    norm
      .replace(FEED_LOOKUP_VARIANT_RE, " ")
      .replace(/\b(tv|channel|network)\b/gi, " ")
      .replace(/\s+/g, " ")
      .trim()
  );
  return out;
}

function nameScoreForChannelId(
  index: XmltvCountryIndex,
  channelId: string,
  nameNorm: string
): number {
  const norm = index.byChannelId.get(channelId);
  if (!norm) return 0;
  if (norm === nameNorm) return 10_000;
  const tokens = nameNorm.split(" ").filter((t) => t.length > 1);
  if (!tokens.length) return 0;
  let overlap = 0;
  for (const t of tokens) if (tokenPresentAsWord(norm, t)) overlap++;
  return overlap * 20 - Math.abs(norm.length - nameNorm.length);
}

function rankMatchedIds(
  index: XmltvCountryIndex,
  matchedIds: string[],
  nameNorm: string
): string[] {
  return [...matchedIds].sort((a, b) => {
    const da = nameScoreForChannelId(index, a, nameNorm);
    const db = nameScoreForChannelId(index, b, nameNorm);
    return db - da;
  });
}

function gatherProgrammesForIds(
  index: XmltvCountryIndex,
  matchedIds: string[],
  fromUnix: number,
  toUnix: number,
  limit: number,
  nameNorm = ""
): { programmes: XmltvProgramme[]; channelId: string | null } {
  const ranked = nameNorm
    ? rankMatchedIds(index, matchedIds, nameNorm)
    : matchedIds;
  for (const id of ranked) {
    const list = programmesForChannel(index, id, fromUnix, toUnix, limit);
    if (list.length) return { programmes: list, channelId: id };
  }
  return { programmes: [], channelId: null };
}

function resolveChannelIdsForNorm(
  index: XmltvCountryIndex,
  norm: string
): { matchedIds: string[]; matchedName: string | null } {
  let matchedIds: string[] = [];
  let matchedName: string | null = null;

  for (const v of collectNormVariants(norm)) {
    matchedIds = index.byName.get(v) ?? [];
    if (matchedIds.length) {
      matchedName = v;
      break;
    }
  }

  if (matchedIds.length === 0) {
    const inputTokens = norm.split(" ").filter((t) => t.length > 1);
    if (inputTokens.length > 0) {
      const inputSet = new Set(inputTokens);
      const headToken = inputTokens[0]!;
      const allowMissing = inputTokens.length >= 4 ? 1 : 0;
      let best: { name: string; score: number; len: number } | null = null;
      for (const candidate of index.byName.keys()) {
        if (candidate.length < 2) continue;
        const cTokens = candidate.split(" ");
        const cSet = new Set(cTokens);
        if (!cSet.has(headToken)) continue;
        let overlap = 0;
        for (const t of inputTokens) if (cSet.has(t)) overlap++;
        const missing = inputTokens.length - overlap;
        if (missing > allowMissing) continue;
        let specificExtras = 0;
        let genericExtras = 0;
        for (const ct of cTokens) {
          if (inputSet.has(ct)) continue;
          if (GENERIC_SUFFIX_TOKENS.has(ct)) genericExtras++;
          else specificExtras++;
        }
        const score =
          overlap * 3 - specificExtras * 2 - genericExtras - missing * 2;
        if (score <= 0) continue;
        if (
          !best ||
          score > best.score ||
          (score === best.score && candidate.length < best.len)
        ) {
          best = { name: candidate, score, len: candidate.length };
        }
      }
      if (best) {
        matchedIds = index.byName.get(best.name) ?? [];
        matchedName = best.name;
      }
    }
  }

  if (matchedIds.length === 0 && norm.length >= 4) {
    const tokens = norm.split(" ").filter((t) => t.length >= 2);
    if (tokens.length >= 2) {
      let best: { name: string; score: number; len: number } | null = null;
      for (const candidate of index.byName.keys()) {
        if (!tokens.every((t) => tokenPresentAsWord(candidate, t))) continue;
        const score =
          tokens.reduce((acc, t) => acc + t.length, 0) * 12 - candidate.length;
        if (
          !best ||
          score > best.score ||
          (score === best.score && candidate.length < best.len)
        ) {
          best = { name: candidate, score, len: candidate.length };
        }
      }
      if (best) {
        matchedIds = index.byName.get(best.name) ?? [];
        matchedName = best.name;
      }
    }
  }

  return { matchedIds, matchedName };
}

function knownXmltvChannelId(index: XmltvCountryIndex, id: string): boolean {
  const trimmed = id.trim();
  if (!trimmed) return false;
  return index.byChannelId.has(trimmed) || index.slots.has(trimmed);
}

function lookupByExactChannelIds(
  index: XmltvCountryIndex,
  ids: string[],
  fromUnix: number,
  toUnix: number,
  limit: number
): EpgMatchResult | null {
  const unique = [
    ...new Set(ids.map((x) => x.trim()).filter((x) => knownXmltvChannelId(index, x))),
  ];
  if (!unique.length) return null;
  const { programmes, channelId } = gatherProgrammesForIds(
    index,
    unique,
    fromUnix,
    toUnix,
    limit
  );
  if (!programmes.length || !channelId) return null;
  const matchedName =
    index.byChannelId.get(channelId) ?? channelId.toLowerCase();
  return {
    programmes,
    matchedName,
    matchedChannelId: channelId,
    source: "iptv-org-id",
  };
}

/**
 * Match a playlist channel to XMLTV programmes (fuzzy + id fast path).
 * Returns programmes only when the XMLTV window has real rows.
 */
export function matchChannelToXmltv(
  index: XmltvCountryIndex,
  rawName: string,
  fromUnix: number,
  toUnix: number,
  limit: number,
  ctx?: EpgLookupContext
): EpgMatchResult {
  const empty: EpgMatchResult = {
    programmes: [],
    matchedName: null,
    matchedChannelId: null,
    source: "iptv-org-epg-pw",
  };

  const resolved = resolveIptvOrgChannel({
    tvgId: ctx?.tvgId,
    epgChannelId: ctx?.epgChannelId,
    rawName,
    countryCode: ctx?.countryCode ?? index.country,
  });

  const idCandidates: string[] = [];
  if (ctx?.tvgId?.trim() && knownXmltvChannelId(index, ctx.tvgId)) {
    idCandidates.push(ctx.tvgId.trim());
  }
  if (
    ctx?.epgChannelId?.trim() &&
    knownXmltvChannelId(index, ctx.epgChannelId)
  ) {
    idCandidates.push(ctx.epgChannelId.trim());
  }
  if (
    resolved?.channelId &&
    knownXmltvChannelId(index, resolved.channelId)
  ) {
    idCandidates.push(resolved.channelId);
  }

  const byId = lookupByExactChannelIds(
    index,
    idCandidates,
    fromUnix,
    toUnix,
    limit
  );
  if (byId) return byId;

  const norm0 = normalizeChannelName(rawName);
  if (!norm0) return empty;

  for (const nameNorm of externalLookupNameVariants(norm0)) {
    const { matchedIds, matchedName } = resolveChannelIdsForNorm(
      index,
      nameNorm
    );
    if (!matchedIds.length) continue;
    const ranked = rankMatchedIds(index, matchedIds, nameNorm);
    const { programmes, channelId } = gatherProgrammesForIds(
      index,
      ranked,
      fromUnix,
      toUnix,
      limit
    );
    if (programmes.length > 0) {
      return {
        programmes,
        matchedName,
        matchedChannelId: channelId ?? ranked[0] ?? null,
        source: "iptv-org-epg-pw",
      };
    }
  }

  return empty;
}

/** True when XMLTV has at least one programme for this playlist row in the window. */
export function channelHasXmltvGuideInWindow(
  index: XmltvCountryIndex,
  rawName: string,
  fromUnix: number,
  toUnix: number,
  ctx?: EpgLookupContext
): boolean {
  return (
    matchChannelToXmltv(index, rawName, fromUnix, toUnix, 1, ctx).programmes
      .length > 0
  );
}

export { normalizeChannelName };