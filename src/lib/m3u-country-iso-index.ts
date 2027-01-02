/**
 * Fast ISO-3166 alpha-2 → small index for M3U catalog columns (0 = unknown).
 */

import { ISO_3166_ALPHA2_CODES } from "@/lib/iso-3166-catalog";
import { TVG_ID_REJECT_SUFFIX } from "@/lib/iso-country-tv-region";

/** Index 0 reserved for unknown; 1..N map to {@link ISO_INDEX_TO_ALPHA2}. */
export const ISO_INDEX_UNKNOWN = 0;

const PAIR_SLOTS = 26 * 26;
const PAIR_TO_INDEX = new Uint16Array(PAIR_SLOTS);
PAIR_TO_INDEX.fill(ISO_INDEX_UNKNOWN);
const REJECT_PAIR = new Uint8Array(PAIR_SLOTS);

const ALPHA2_TO_INDEX = new Map<string, number>();
export const ISO_INDEX_TO_ALPHA2: string[] = [""];

function pairSlot(a: number, b: number): number {
  const u = (a | 0x20) - 97;
  const v = (b | 0x20) - 97;
  if (u < 0 || u > 25 || v < 0 || v > 25) return -1;
  return u * 26 + v;
}

function fillPairIndex(code: string, idx: number): void {
  const slot = pairSlot(code.charCodeAt(0), code.charCodeAt(1));
  if (slot >= 0) PAIR_TO_INDEX[slot] = idx;
}

for (let i = 0; i < ISO_3166_ALPHA2_CODES.length; i++) {
  const code = ISO_3166_ALPHA2_CODES[i]!;
  const idx = i + 1;
  ISO_INDEX_TO_ALPHA2.push(code);
  ALPHA2_TO_INDEX.set(code, idx);
  fillPairIndex(code, idx);
}

const gbIdx = ALPHA2_TO_INDEX.get("GB");
if (gbIdx) fillPairIndex("UK", gbIdx);

for (const reject of TVG_ID_REJECT_SUFFIX) {
  if (reject.length !== 2) continue;
  const slot = pairSlot(reject.charCodeAt(0), reject.charCodeAt(1));
  if (slot >= 0) REJECT_PAIR[slot] = 1;
}

const ALIAS_PAIR_INDEX = new Map<number, number>();
const ALIAS_TO_ALPHA2: Record<string, string> = {
  UK: "GB",
  ENG: "GB",
  USA: "US",
  CAN: "CA",
  GBR: "GB",
  AUS: "AU",
  NAM: "NA",
};
for (const [alias, alpha2] of Object.entries(ALIAS_TO_ALPHA2)) {
  const slot = pairSlot(alias.charCodeAt(0), alias.charCodeAt(1));
  const idx = ALPHA2_TO_INDEX.get(alpha2);
  if (slot >= 0 && idx) ALIAS_PAIR_INDEX.set(slot, idx);
  if (alias.length === 3) {
    const slot2 = pairSlot(alias.charCodeAt(0), alias.charCodeAt(1));
    if (slot2 >= 0 && idx) ALIAS_PAIR_INDEX.set(slot2, idx);
  }
}

const LA_PAIR_SLOT = pairSlot("L".charCodeAt(0), "A".charCodeAt(0));

function isoIndexFromBytePair(a: number, b: number): number {
  const slot = pairSlot(a, b);
  if (slot < 0) return ISO_INDEX_UNKNOWN;
  return PAIR_TO_INDEX[slot] ?? ISO_INDEX_UNKNOWN;
}

export function isoIndexFromAlpha2(code: string | null | undefined): number {
  if (!code?.trim()) return ISO_INDEX_UNKNOWN;
  let u = code.trim().toUpperCase();
  u = ALIAS_TO_ALPHA2[u] ?? u;
  if (u.length !== 2) return ISO_INDEX_UNKNOWN;
  return ALPHA2_TO_INDEX.get(u) ?? ISO_INDEX_UNKNOWN;
}

export function alpha2FromIsoIndex(index: number): string | undefined {
  if (index <= 0 || index >= ISO_INDEX_TO_ALPHA2.length) return undefined;
  const code = ISO_INDEX_TO_ALPHA2[index];
  return code || undefined;
}

function trimAsciiRange(
  buf: Buffer,
  start: number,
  end: number
): { start: number; end: number } {
  while (start < end && buf[start]! <= 0x20) start += 1;
  while (end > start && buf[end - 1]! <= 0x20) end -= 1;
  return { start, end };
}

/** Parse `tvg-country="us"` / `tvg-country="USA"` from raw EXTINF bytes. */
export function isoIndexFromTvgCountryBytes(
  buf: Buffer,
  start: number,
  end: number
): number {
  const { start: s, end: e } = trimAsciiRange(buf, start, end);
  const len = e - s;
  if (len === 2) {
    return isoIndexFromBytePair(buf[s]!, buf[s + 1]!);
  }
  if (len === 3) {
    const slot = pairSlot(buf[s]!, buf[s + 1]!);
    if (slot >= 0) {
      const aliased = ALIAS_PAIR_INDEX.get(slot);
      if (aliased) return aliased;
    }
  }
  return ISO_INDEX_UNKNOWN;
}

const AT = 0x40;
const DOT = 0x2e;
const DASH = 0x2d;
const UNDER = 0x5f;

function isSep(c: number): boolean {
  return c === DOT || c === DASH || c === UNDER;
}

/** Country suffix on tvg-id bytes (`cnn.us`, `Sky.News.uk`, `CNN.us@HD`). */
export function isoIndexFromTvgIdBytes(
  buf: Buffer,
  start: number,
  end: number
): number {
  const trimmed = trimAsciiRange(buf, start, end);
  const s = trimmed.start;
  let e = trimmed.end;
  if (s >= e) return ISO_INDEX_UNKNOWN;
  let at = e - 1;
  while (at >= s && buf[at]! !== AT) at -= 1;
  if (at >= s) e = at;

  const coreEnd = e;
  let dot = coreEnd - 1;
  while (dot >= s && buf[dot]! !== DOT && !isSep(buf[dot]!)) dot -= 1;
  if (dot >= s && isSep(buf[dot]!) && coreEnd - dot - 1 === 2) {
    const a = dot + 1;
    const slot = pairSlot(buf[a]!, buf[a + 1]!);
    if (slot >= 0 && !REJECT_PAIR[slot]) {
      const idx = PAIR_TO_INDEX[slot]!;
      if (idx !== ISO_INDEX_UNKNOWN) return idx;
    }
  }

  let segCount = 0;
  let nonTwo = false;
  let p = s;
  while (p < e) {
    const segStart = p;
    while (p < e && !isSep(buf[p]!)) p += 1;
    if (p - segStart !== 2) nonTwo = true;
    segCount += 1;
    while (p < e && isSep(buf[p]!)) p += 1;
  }

  let pos = e;
  while (pos > s) {
    while (pos > s && isSep(buf[pos - 1]!)) pos -= 1;
    const segEnd = pos;
    while (pos > s && !isSep(buf[pos - 1]!)) pos -= 1;
    const segStart = pos;
    if (segEnd - segStart === 2) {
      const slot = pairSlot(buf[segStart]!, buf[segStart + 1]!);
      if (slot >= 0 && !REJECT_PAIR[slot]) {
        if (
          slot === LA_PAIR_SLOT &&
          (nonTwo || segCount > 1)
        ) {
          continue;
        }
        const idx = PAIR_TO_INDEX[slot]!;
        if (idx !== ISO_INDEX_UNKNOWN) return idx;
      }
    }
  }
  return ISO_INDEX_UNKNOWN;
}

export function resolveIsoIndexFromExtinfBytes(
  buf: Buffer,
  tvgCountryOff: number,
  tvgCountryEnd: number,
  tvgIdOff: number,
  tvgIdEnd: number
): number {
  if (tvgCountryEnd > tvgCountryOff) {
    const c = isoIndexFromTvgCountryBytes(buf, tvgCountryOff, tvgCountryEnd);
    if (c !== ISO_INDEX_UNKNOWN) return c;
  }
  if (tvgIdEnd > tvgIdOff) {
    const c = isoIndexFromTvgIdBytes(buf, tvgIdOff, tvgIdEnd);
    if (c !== ISO_INDEX_UNKNOWN) return c;
  }
  return ISO_INDEX_UNKNOWN;
}