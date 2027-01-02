import type { M3uCatalogBuildScratch } from "@/lib/m3u-compact-catalog";
import {
  internM3uIconFromBytes,
  pushM3uCatalogRowBytes,
} from "@/lib/m3u-compact-catalog";
import {
  ISO_INDEX_UNKNOWN,
  resolveIsoIndexFromExtinfBytes,
} from "@/lib/m3u-country-iso-index";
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

function findQuotedAttr(
  buf: Buffer,
  attrStart: number,
  attrEnd: number,
  key: readonly number[]
): { start: number; end: number } {
  const keyLen = key.length;
  for (let i = attrStart; i + keyLen + 2 <= attrEnd; i++) {
    let ok = true;
    for (let k = 0; k < keyLen; k++) {
      if (buf[i + k] !== key[k]) {
        ok = false;
        break;
      }
    }
    if (!ok) continue;
    if (buf[i + keyLen] !== EQ || buf[i + keyLen + 1] !== QUOTE) continue;
    const vStart = i + keyLen + 2;
    for (let j = vStart; j < attrEnd; j++) {
      if (buf[j] === QUOTE) {
        return { start: vStart, end: j };
      }
    }
    return { start: 0, end: 0 };
  }
  return { start: 0, end: 0 };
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

  let group = findQuotedAttr(buf, attrStart, attrEnd, KEY_GROUP_TITLE);
  if (group.start >= group.end) {
    group = findQuotedAttr(buf, attrStart, attrEnd, KEY_GROUP_TITLE_ALT);
  }
  let logo = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_LOGO);
  if (logo.start >= logo.end) {
    logo = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_LOGO_ALT);
  }
  let tvgName = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_NAME);
  if (tvgName.start >= tvgName.end) {
    tvgName = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_NAME_ALT);
  }
  let tvgId = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_ID);
  if (tvgId.start >= tvgId.end) {
    tvgId = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_ID_ALT);
  }
  let tvgCountry = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_COUNTRY);
  if (tvgCountry.start >= tvgCountry.end) {
    tvgCountry = findQuotedAttr(buf, attrStart, attrEnd, KEY_TVG_COUNTRY_ALT);
  }

  return {
    displayNameOff,
    displayNameEnd,
    groupTitleOff: group.start,
    groupTitleEnd: group.end,
    tvgLogoOff: logo.start,
    tvgLogoEnd: logo.end,
    tvgNameOff: tvgName.start,
    tvgNameEnd: tvgName.end,
    tvgIdOff: tvgId.start,
    tvgIdEnd: tvgId.end,
    tvgCountryOff: tvgCountry.start,
    tvgCountryEnd: tvgCountry.end,
  };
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
  const fields = parseExtinfLineBytes(lineBuf, start, end);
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
      : resolveIsoIndexFromExtinfBytes(
          p.lineBuf,
          p.tvgCountryOff,
          p.tvgCountryEnd,
          p.tvgIdOff,
          p.tvgIdEnd
        );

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