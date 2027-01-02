import type { M3uCatalogBuildScratch } from "@/lib/m3u-compact-catalog";
import {
  internM3uIconFromBytes,
  pushM3uCatalogRowBytes,
} from "@/lib/m3u-compact-catalog";
import { ISO_INDEX_UNKNOWN } from "@/lib/m3u-country-iso-index";
import {
  M3uCountryIsoByteMemo,
} from "@/lib/m3u-country-iso-memo";
import type { Category } from "@/lib/xtream-types";

const LF = 0x0a;
const CR = 0x0d;
const HASH = 0x23;
const COMMA = 0x2c;
const QUOTE = 0x22;
const EQ = 0x3d;

const BOM_0 = 0xef;
const BOM_1 = 0xbb;
const BOM_2 = 0xbf;

const decoder = new TextDecoder("utf-8", { fatal: false });

export type ExtinfFields = {
  displayNameOff: number;
  displayNameEnd: number;
  groupTitleOff: number;
  groupTitleEnd: number;
  tvgLogoOff: number;
  tvgLogoEnd: number;
  tvgNameOff: number;
  tvgNameEnd: number;
  tvgIdOff: number;
  tvgIdEnd: number;
  tvgCountryOff: number;
  tvgCountryEnd: number;
  countryIsoIndex: number;
};

export function trimAsciiWsRange(
  buf: Buffer,
  start: number,
  end: number
): { start: number; end: number } {
  while (start < end && (buf[start]! <= 0x20 || buf[start] === 0x7f)) start += 1;
  while (end > start && (buf[end - 1]! <= 0x20 || buf[end - 1] === 0x7f)) end -= 1;
  return { start, end };
}

function bytesEqual(
  buf: Buffer,
  aStart: number,
  aEnd: number,
  pat: readonly number[]
): boolean {
  if (aEnd - aStart !== pat.length) return false;
  for (let i = 0; i < pat.length; i++) {
    if (buf[aStart + i] !== pat[i]) return false;
  }
  return true;
}

function bytesEqualAsciiLower(
  buf: Buffer,
  start: number,
  end: number,
  ascii: string
): boolean {
  if (end - start !== ascii.length) return false;
  for (let i = 0; i < ascii.length; i++) {
    let c = buf[start + i]!;
    if (c >= 0x41 && c <= 0x5a) c += 0x20;
    const e = ascii.charCodeAt(i);
    if (c !== e) return false;
  }
  return true;
}

const PAT_EXTM3U = [HASH, 0x45, 0x58, 0x54, 0x4d, 0x33, 0x55] as const;
const PAT_EXTINF = [
  HASH,
  0x45,
  0x58,
  0x54,
  0x49,
  0x4e,
  0x46,
  0x3a,
] as const;

/** Locate last comma outside double quotes in [start, end). */
export function lastUnquotedComma(buf: Buffer, start: number, end: number): number {
  let inQuotes = false;
  let last = -1;
  for (let i = start; i < end; i++) {
    const c = buf[i]!;
    if (c === QUOTE) {
      inQuotes = !inQuotes;
      continue;
    }
    if (!inQuotes && c === COMMA) last = i;
  }
  return last;
}

function keyMatches(
  buf: Buffer,
  pos: number,
  attrEnd: number,
  key: readonly number[]
): boolean {
  const keyLen = key.length;
  if (pos + keyLen + 2 > attrEnd) return false;
  for (let k = 0; k < keyLen; k++) {
    if (buf[pos + k] !== key[k]) return false;
  }
  return buf[pos + keyLen] === EQ && buf[pos + keyLen + 1] === QUOTE;
}

const KEY_GROUP_TITLE = [
  0x67, 0x72, 0x6f, 0x75, 0x70, 0x2d, 0x74, 0x69, 0x74, 0x6c, 0x65,
] as const;
const KEY_GROUP_TITLE_ALT = [
  0x67, 0x72, 0x6f, 0x75, 0x70, 0x5f, 0x74, 0x69, 0x74, 0x6c, 0x65,
] as const;
const KEY_TVG_LOGO = [
  0x74, 0x76, 0x67, 0x2d, 0x6c, 0x6f, 0x67, 0x6f,
] as const;
const KEY_TVG_LOGO_ALT = [
  0x74, 0x76, 0x67, 0x5f, 0x6c, 0x6f, 0x67, 0x6f,
] as const;
const KEY_TVG_NAME = [
  0x74, 0x76, 0x67, 0x2d, 0x6e, 0x61, 0x6d, 0x65,
] as const;
const KEY_TVG_NAME_ALT = [
  0x74, 0x76, 0x67, 0x5f, 0x6e, 0x61, 0x6d, 0x65,
] as const;
const KEY_TVG_ID = [0x74, 0x76, 0x67, 0x2d, 0x69, 0x64] as const;
const KEY_TVG_ID_ALT = [0x74, 0x76, 0x67, 0x5f, 0x69, 0x64] as const;
const KEY_TVG_COUNTRY = [
  0x74,
  0x76,
  0x67,
  0x2d,
  0x63,
  0x6f,
  0x75,
  0x6e,
  0x74,
  0x72,
  0x79,
] as const;
const KEY_TVG_COUNTRY_ALT = [
  0x74,
  0x76,
  0x67,
  0x5f,
  0x63,
  0x6f,
  0x75,
  0x6e,
  0x74,
  0x72,
  0x79,
] as const;

function setSpan(
  fields: ExtinfFields,
  slot:
    | "groupTitleOff"
    | "tvgLogoOff"
    | "tvgNameOff"
    | "tvgIdOff"
    | "tvgCountryOff",
  start: number,
  end: number
): void {
  fields[slot] = start;
  const endKey = slot.replace("Off", "End") as keyof ExtinfFields;
  (fields[endKey] as number) = end;
}

function assignAttrKey(
  fields: ExtinfFields,
  buf: Buffer,
  attrEnd: number,
  keyStart: number,
  vStart: number,
  vEnd: number
): void {
  if (
    fields.groupTitleEnd <= fields.groupTitleOff &&
    (keyMatches(buf, keyStart, attrEnd, KEY_GROUP_TITLE) ||
      keyMatches(buf, keyStart, attrEnd, KEY_GROUP_TITLE_ALT))
  ) {
    setSpan(fields, "groupTitleOff", vStart, vEnd);
    return;
  }
  if (
    fields.tvgLogoEnd <= fields.tvgLogoOff &&
    (keyMatches(buf, keyStart, attrEnd, KEY_TVG_LOGO) ||
      keyMatches(buf, keyStart, attrEnd, KEY_TVG_LOGO_ALT))
  ) {
    setSpan(fields, "tvgLogoOff", vStart, vEnd);
    return;
  }
  if (
    fields.tvgNameEnd <= fields.tvgNameOff &&
    (keyMatches(buf, keyStart, attrEnd, KEY_TVG_NAME) ||
      keyMatches(buf, keyStart, attrEnd, KEY_TVG_NAME_ALT))
  ) {
    setSpan(fields, "tvgNameOff", vStart, vEnd);
    return;
  }
  if (
    fields.tvgIdEnd <= fields.tvgIdOff &&
    (keyMatches(buf, keyStart, attrEnd, KEY_TVG_ID) ||
      keyMatches(buf, keyStart, attrEnd, KEY_TVG_ID_ALT))
  ) {
    setSpan(fields, "tvgIdOff", vStart, vEnd);
    return;
  }
  if (
    fields.tvgCountryEnd <= fields.tvgCountryOff &&
    (keyMatches(buf, keyStart, attrEnd, KEY_TVG_COUNTRY) ||
      keyMatches(buf, keyStart, attrEnd, KEY_TVG_COUNTRY_ALT))
  ) {
    setSpan(fields, "tvgCountryOff", vStart, vEnd);
  }
}

function scanQuotedAttrs(
  buf: Buffer,
  attrStart: number,
  attrEnd: number,
  memo?: M3uCountryIsoByteMemo
): ExtinfFields {
  const fields: ExtinfFields = {
    displayNameOff: 0,
    displayNameEnd: 0,
    groupTitleOff: 0,
    groupTitleEnd: 0,
    tvgLogoOff: 0,
    tvgLogoEnd: 0,
    tvgNameOff: 0,
    tvgNameEnd: 0,
    tvgIdOff: 0,
    tvgIdEnd: 0,
    tvgCountryOff: 0,
    tvgCountryEnd: 0,
    countryIsoIndex: ISO_INDEX_UNKNOWN,
  };
  let i = attrStart;
  while (i < attrEnd) {
    while (i < attrEnd && buf[i]! <= 0x20) i += 1;
    if (i >= attrEnd) break;
    const keyStart = i;
    while (i < attrEnd && buf[i]! !== EQ && buf[i]! > 0x20) i += 1;
    if (i >= attrEnd || buf[i]! !== EQ) {
      i += 1;
      continue;
    }
    if (i + 1 >= attrEnd || buf[i + 1]! !== QUOTE) {
      i += 1;
      continue;
    }
    const vStart = i + 2;
    let vEnd = vStart;
    while (vEnd < attrEnd && buf[vEnd]! !== QUOTE) vEnd += 1;
    assignAttrKey(fields, buf, attrEnd, keyStart, vStart, vEnd);
    if (memo && fields.tvgCountryEnd > fields.tvgCountryOff) {
      fields.countryIsoIndex = memo.resolveFromSpans(
        buf,
        fields.tvgCountryOff,
        fields.tvgCountryEnd,
        0,
        0
      );
    }
    i = vEnd < attrEnd ? vEnd + 1 : attrEnd;
  }
  if (
    memo &&
    fields.countryIsoIndex === ISO_INDEX_UNKNOWN &&
    fields.tvgIdEnd > fields.tvgIdOff
  ) {
    fields.countryIsoIndex = memo.resolveFromSpans(
      buf,
      0,
      0,
      fields.tvgIdOff,
      fields.tvgIdEnd
    );
  }
  return fields;
}

export function parseExtinfLineBytes(
  buf: Buffer,
  lineStart: number,
  lineEnd: number
): ExtinfFields | null {
  const { start, end } = trimAsciiWsRange(buf, lineStart, lineEnd);
  if (end - start < PAT_EXTINF.length) return null;
  if (!bytesEqual(buf, start, start + PAT_EXTINF.length, PAT_EXTINF)) {
    return null;
  }
  let bodyStart = start + PAT_EXTINF.length;
  while (bodyStart < end && buf[bodyStart]! <= 0x20) bodyStart += 1;

  const comma = lastUnquotedComma(buf, bodyStart, end);
  let displayNameOff = 0;
  let displayNameEnd = 0;
  let attrEnd = end;
  if (comma >= 0) {
    attrEnd = comma;
    displayNameOff = comma + 1;
    while (displayNameOff < end && buf[displayNameOff]! <= 0x20) {
      displayNameOff += 1;
    }
    displayNameEnd = end;
    while (displayNameEnd > displayNameOff && buf[displayNameEnd - 1]! <= 0x20) {
      displayNameEnd -= 1;
    }
  }

  const attrStart = bodyStart;
  while (attrEnd > attrStart && buf[attrEnd - 1]! <= 0x20) attrEnd -= 1;

  const attrs = scanQuotedAttrs(buf, attrStart, attrEnd);
  attrs.displayNameOff = displayNameOff;
  attrs.displayNameEnd = displayNameEnd;
  return attrs;
}

export function parseExtinfLineBytesWithCountry(
  buf: Buffer,
  lineStart: number,
  lineEnd: number,
  memo: M3uCountryIsoByteMemo
): ExtinfFields | null {
  const { start, end } = trimAsciiWsRange(buf, lineStart, lineEnd);
  if (end - start < PAT_EXTINF.length) return null;
  if (!bytesEqual(buf, start, start + PAT_EXTINF.length, PAT_EXTINF)) {
    return null;
  }
  let bodyStart = start + PAT_EXTINF.length;
  while (bodyStart < end && buf[bodyStart]! <= 0x20) bodyStart += 1;

  const comma = lastUnquotedComma(buf, bodyStart, end);
  let displayNameOff = 0;
  let displayNameEnd = 0;
  let attrEnd = end;
  if (comma >= 0) {
    attrEnd = comma;
    displayNameOff = comma + 1;
    while (displayNameOff < end && buf[displayNameOff]! <= 0x20) {
      displayNameOff += 1;
    }
    displayNameEnd = end;
    while (displayNameEnd > displayNameOff && buf[displayNameEnd - 1]! <= 0x20) {
      displayNameEnd -= 1;
    }
  }

  const attrStart = bodyStart;
  while (attrEnd > attrStart && buf[attrEnd - 1]! <= 0x20) attrEnd -= 1;

  const attrs = scanQuotedAttrs(buf, attrStart, attrEnd, memo);
  attrs.displayNameOff = displayNameOff;
  attrs.displayNameEnd = displayNameEnd;
  return attrs;
}

function bytesMatchAt(
  buf: Buffer,
  pos: number,
  end: number,
  ascii: string
): boolean {
  if (pos + ascii.length > end) return false;
  for (let k = 0; k < ascii.length; k++) {
    let c = buf[pos + k]!;
    if (c >= 0x41 && c <= 0x5a) c += 0x20;
    if (c !== ascii.charCodeAt(k)) return false;
  }
  return true;
}

export function isHttpStreamUrlBytes(
  buf: Buffer,
  start: number,
  end: number
): boolean {
  if (end - start < 7) return false;
  return (
    bytesMatchAt(buf, start, end, "http://") ||
    bytesMatchAt(buf, start, end, "https://")
  );
}

export function m3uEntryLooksLikeVodBytes(
  buf: Buffer,
  start: number,
  end: number
): boolean {
  let pathEnd = end;
  for (let i = start; i < end; i++) {
    const c = buf[i]!;
    if (c === 0x3f || c === 0x23) {
      pathEnd = i;
      break;
    }
  }
  for (let i = start; i + 6 < pathEnd; i++) {
    if (buf[i] !== 0x2f) continue;
    if (
      bytesMatchAt(buf, i, pathEnd, "/movie/") ||
      bytesMatchAt(buf, i, pathEnd, "/series/") ||
      bytesMatchAt(buf, i, pathEnd, "/vod/")
    ) {
      return true;
    }
  }
  for (let i = start; i + 4 < pathEnd; i++) {
    if (buf[i] !== 0x2e) continue;
    if (
      bytesMatchAt(buf, i, pathEnd, ".mp4") ||
      bytesMatchAt(buf, i, pathEnd, ".mkv") ||
      bytesMatchAt(buf, i, pathEnd, ".avi") ||
      bytesMatchAt(buf, i, pathEnd, ".webm") ||
      bytesMatchAt(buf, i, pathEnd, ".mov")
    ) {
      return true;
    }
  }
  return false;
}

export function utf8BytesToString(buf: Buffer, start: number, end: number): string {
  if (start >= end) return "";
  return decoder.decode(buf.subarray(start, end));
}

export class GroupTitleIntern {
  private readonly byKey = new Map<string, string>();

  intern(buf: Buffer, start: number, end: number, fallback = "Uncategorized"): string {
    if (start >= end) return this.internLiteral(fallback);
    const key = buf.toString("base64", start, end);
    const hit = this.byKey.get(key);
    if (hit !== undefined) return hit;
    const text = decoder.decode(buf.subarray(start, end)).trim() || fallback;
    this.byKey.set(key, text);
    return text;
  }

  internLiteral(text: string): string {
    const hit = this.byKey.get(`lit:${text}`);
    if (hit !== undefined) return hit;
    this.byKey.set(`lit:${text}`, text);
    return text;
  }
}

export type M3uByteParseStats = {
  lineCount: number;
  liveCount: number;
  vodSkipped: number;
  invalidLines: number;
};

export type PendingExtinf = ExtinfFields & { lineBuf: Buffer };

export type M3uByteCatalogSink = {
  stats: M3uByteParseStats;
  /** When false, skips per-channel ISO indexing (main-line parse budget). */
  resolveChannelCountryIso?: boolean;
  countryIsoMemo?: M3uCountryIsoByteMemo;
  scratch: M3uCatalogBuildScratch;
  categories: Category[];
  groupToCategoryIndex: Map<string, number>;
  categoryIdByIndex: string[];
  countByCategoryId: Record<string, number>;
  intern: InstanceType<typeof GroupTitleIntern>;
  nextCategoryNum: number;
  sawHeader: boolean;
  expected: number;
  writeIndex: number;
};

function resolveDisplayNameRange(
  buf: Buffer,
  fields: ExtinfFields
): { start: number; end: number } {
  if (
    fields.displayNameEnd > fields.displayNameOff) {
    return {
      start: fields.displayNameOff,
      end: fields.displayNameEnd,
    };
  }
  if (fields.tvgNameEnd > fields.tvgNameOff) {
    return { start: fields.tvgNameOff, end: fields.tvgNameEnd };
  }
  const enc = new TextEncoder();
  const ch = enc.encode("Channel");
  const b = Buffer.from(ch);
  // caller uses appendLiteralName for default — return empty marker
  return { start: 0, end: 0 };
}

const DEFAULT_NAME_BYTES = Buffer.from("Channel", "utf8");

export function ingestExtinfLine(
  sink: M3uByteCatalogSink,
  lineBuf: Buffer,
  start: number,
  end: number
): PendingExtinf | null {
  const fields =
    sink.resolveChannelCountryIso !== false && sink.countryIsoMemo
      ? parseExtinfLineBytesWithCountry(lineBuf, start, end, sink.countryIsoMemo)
      : parseExtinfLineBytes(lineBuf, start, end);
  if (!fields) {
    sink.stats.invalidLines += 1;
    return null;
  }
  return { ...fields, lineBuf };
}

export function ingestUrlLine(
  sink: M3uByteCatalogSink,
  lineBuf: Buffer,
  start: number,
  end: number,
  pending: PendingExtinf | null,
  opts: { maxLive: number; onLiveRow: () => void }
): { done: boolean; pending: PendingExtinf | null } {
  const { start: u0, end: u1 } = trimAsciiWsRange(lineBuf, start, end);
  if (!isHttpStreamUrlBytes(lineBuf, u0, u1)) {
    if (lineBuf[u0] !== HASH) sink.stats.invalidLines += 1;
    return { done: false, pending };
  }
  if (!pending) {
    sink.stats.invalidLines += 1;
    return { done: false, pending: null };
  }
  if (m3uEntryLooksLikeVodBytes(lineBuf, u0, u1)) {
    sink.stats.vodSkipped += 1;
    return { done: false, pending: null };
  }

  const p = pending;
  const groupTitle = p.groupTitleEnd > p.groupTitleOff
    ? sink.intern.intern(p.lineBuf, p.groupTitleOff, p.groupTitleEnd)
    : sink.intern.internLiteral("Uncategorized");

  let categoryIndex = sink.groupToCategoryIndex.get(groupTitle);
  let categoryId: string;
  if (categoryIndex === undefined) {
    categoryIndex = sink.categories.length;
    categoryId = String(sink.nextCategoryNum++);
    sink.groupToCategoryIndex.set(groupTitle, categoryIndex);
    sink.categoryIdByIndex[categoryIndex] = categoryId;
    sink.categories.push({
      category_id: categoryId,
      category_name: groupTitle,
      parent_id: 0,
    });
    sink.countByCategoryId[categoryId] = 0;
  } else {
    categoryId = sink.categoryIdByIndex[categoryIndex]!;
  }

  const nameRange = resolveDisplayNameRange(p.lineBuf, p);
  const iconIndex = internM3uIconFromBytes(
    sink.scratch,
    p.lineBuf,
    p.tvgLogoOff,
    p.tvgLogoEnd
  );
  const countryIsoIndex =
    sink.resolveChannelCountryIso === false
      ? ISO_INDEX_UNKNOWN
      : p.countryIsoIndex;

  const row = {
    nameBuf: p.lineBuf,
    nameStart:
      nameRange.end > nameRange.start ? nameRange.start : 0,
    nameEnd: nameRange.end > nameRange.start ? nameRange.end : 0,
    nameLiteral:
      nameRange.end > nameRange.start ? null : DEFAULT_NAME_BYTES,
    urlBuf: lineBuf,
    urlStart: u0,
    urlEnd: u1,
    categoryIndex,
    iconIndex,
    countryIsoIndex,
  };

  if (sink.expected > 0) {
    pushM3uCatalogRowBytes(sink.scratch, row, sink.writeIndex++);
  } else {
    pushM3uCatalogRowBytes(sink.scratch, row);
  }
  sink.countByCategoryId[categoryId] =
    (sink.countByCategoryId[categoryId] ?? 0) + 1;
  sink.stats.liveCount += 1;
  opts.onLiveRow();

  const done = sink.stats.liveCount >= opts.maxLive;
  return { done, pending: null };
}

export function isExtm3uLine(buf: Buffer, start: number, end: number): boolean {
  const { start: s, end: e } = trimAsciiWsRange(buf, start, end);
  return bytesEqual(buf, s, e, PAT_EXTM3U);
}

export function isExtinfLine(buf: Buffer, start: number, end: number): boolean {
  const { start: s, end: e } = trimAsciiWsRange(buf, start, end);
  if (e - s < PAT_EXTINF.length) return false;
  return bytesEqual(buf, s, s + PAT_EXTINF.length, PAT_EXTINF);
}

/** Incremental line scanner — only buffers an incomplete tail. */
export class M3uPlaylistByteScanner {
  private carry = Buffer.alloc(0);
  private bomChecked = false;

  reset(): void {
    this.carry = Buffer.alloc(0);
    this.bomChecked = false;
  }

  feed(
    chunk: Buffer,
    onLine: (buf: Buffer, start: number, end: number) => void
  ): void {
    if (!chunk.length) return;
    let data = chunk;
    let base = 0;
    if (this.carry.length > 0) {
      data = Buffer.concat([this.carry, chunk]);
      base = 0;
      this.carry = Buffer.alloc(0);
    }

    if (!this.bomChecked) {
      this.bomChecked = true;
      if (
        data.length >= 3 &&
        data[0] === BOM_0 &&
        data[1] === BOM_1 &&
        data[2] === BOM_2
      ) {
        base = 3;
      }
    }

    let lineStart = base;
    for (let i = base; i < data.length; i++) {
      if (data[i] === LF) {
        let lineEnd = i;
        if (lineEnd > lineStart && data[lineEnd - 1] === CR) lineEnd -= 1;
        onLine(data, lineStart, lineEnd);
        lineStart = i + 1;
      }
    }
    if (lineStart < data.length) {
      this.carry = Buffer.from(data.subarray(lineStart));
    }
  }

  flush(onLine: (buf: Buffer, start: number, end: number) => void): void {
    if (this.carry.length > 0) {
      onLine(this.carry, 0, this.carry.length);
      this.carry = Buffer.alloc(0);
    }
  }
}