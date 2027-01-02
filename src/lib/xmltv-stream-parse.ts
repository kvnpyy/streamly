/**
 * Incremental XMLTV parser — compact in-window programme storage.
 */

import { normalizeChannelName } from "@/lib/epg-normalize";

export type XmltvProgramme = {
  channelId: string;
  start: number;
  end: number;
  title: string;
  description?: string;
};

export type XmltvParseOptions = {
  pastWindowS?: number;
  futureWindowS?: number;
  maxProgrammes?: number;
  /** Unix seconds — defaults to Date.now()/1000 when parsing. */
  nowSec?: number;
};

export type XmltvCountryIndex = {
  country: string;
  loadedAt: number;
  byName: Map<string, string[]>;
  byChannelId: Map<string, string>;
  /** Packed [startSec, endSec, …] per XMLTV channel id. */
  slots: Map<string, Uint32Array>;
  /** Parallel title pool indices (uint16) per programme slot index. */
  titleIdx: Map<string, Uint16Array>;
  titlePool: string[];
  size: number;
};

const CHANNEL_BLOCK_RE =
  /<channel\s+id="([^"]+)"[^>]*>[\s\S]*?<display-name[^>]*>([^<]*)<\/display-name>/g;
const ATTR_RE = /(\w+)="([^"]*)"/g;

function decodeEntities(s: string): string {
  return s
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(parseInt(n, 10)));
}

export function parseXmltvDate(s: string): number {
  const m = s.match(
    /^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*([+-]\d{2})(\d{2})?$/
  );
  if (!m) return 0;
  const [, y, mo, d, h, mi, se, tzH = "+00", tzM = "00"] = m;
  const tzMin =
    parseInt(tzH, 10) * 60 +
    (tzH.startsWith("-") ? -parseInt(tzM, 10) : parseInt(tzM, 10));
  const utc = Date.UTC(+y, +mo - 1, +d, +h, +mi, +se);
  return Math.floor((utc - tzMin * 60_000) / 1000);
}

export function createEmptyXmltvIndex(country: string): XmltvCountryIndex {
  return {
    country,
    loadedAt: Date.now(),
    byName: new Map(),
    byChannelId: new Map(),
    slots: new Map(),
    titleIdx: new Map(),
    titlePool: [],
    size: 0,
  };
}

function indexChannel(
  index: XmltvCountryIndex,
  id: string,
  displayName: string
): void {
  const norm = normalizeChannelName(decodeEntities(displayName));
  if (!norm) return;
  index.byChannelId.set(id, norm);
  const arr = index.byName.get(norm);
  if (arr) {
    if (!arr.includes(id)) arr.push(id);
  } else {
    index.byName.set(norm, [id]);
  }
}

function internTitle(index: XmltvCountryIndex, title: string): number {
  const t = title.trim();
  if (!t) return 0xffff;
  const existing = index.titlePool.indexOf(t);
  if (existing !== -1) return existing;
  const next = index.titlePool.length;
  index.titlePool.push(t);
  return next;
}

function appendSlot(
  index: XmltvCountryIndex,
  channelId: string,
  start: number,
  end: number,
  titleIdx: number
): void {
  if (!index.byChannelId.has(channelId)) return;
  const prev = index.slots.get(channelId);
  const prevT = index.titleIdx.get(channelId);
  const prevLen = prev ? prev.length : 0;
  const slots = new Uint32Array(prevLen + 2);
  const titles = new Uint16Array((prevLen >> 1) + 1);
  if (prev) slots.set(prev);
  if (prevT) titles.set(prevT);
  slots[prevLen] = start;
  slots[prevLen + 1] = end;
  titles[(prevLen >> 1)] = titleIdx;
  index.slots.set(channelId, slots);
  index.titleIdx.set(channelId, titles);
  index.size += 1;
}

function parseProgrammeInnerAttrs(attrs: string): {
  channel?: string;
  start?: string;
  stop?: string;
} {
  const out: { channel?: string; start?: string; stop?: string } = {};
  ATTR_RE.lastIndex = 0;
  for (let m; (m = ATTR_RE.exec(attrs)); ) {
    const key = m[1]!;
    const val = m[2]!;
    if (key === "channel") out.channel = val;
    else if (key === "start") out.start = val;
    else if (key === "stop") out.stop = val;
  }
  return out;
}

function parseProgrammeBlock(
  index: XmltvCountryIndex,
  block: string,
  cutoff: number,
  horizon: number,
  maxP: number
): void {
  if (index.size >= maxP) return;
  const open = block.match(/^<programme\s+([^>]+)>/);
  if (!open) return;
  const { channel, start: startRaw, stop: stopRaw } = parseProgrammeInnerAttrs(
    open[1]!
  );
  if (!channel || !startRaw || !stopRaw) return;
  const start = parseXmltvDate(startRaw);
  const end = parseXmltvDate(stopRaw);
  if (!start || !end || end < cutoff || start > horizon) return;
  const tMatch = block.match(/<title[^>]*>([\s\S]*?)<\/title>/);
  if (!tMatch) return;
  const title = decodeEntities(tMatch[1]!).trim();
  if (!title) return;
  const ti = internTitle(index, title);
  appendSlot(index, channel, start, end, ti);
}

/** Extract and parse all complete programme/channel blocks from buffered text. */
export function drainXmltvBuffer(
  index: XmltvCountryIndex,
  buffer: string,
  opts?: XmltvParseOptions
): string {
  const now = opts?.nowSec ?? Math.floor(Date.now() / 1000);
  const past = opts?.pastWindowS ?? 2 * 60 * 60;
  const future = opts?.futureWindowS ?? 24 * 60 * 60;
  const cutoff = now - past;
  const horizon = now + future;
  const maxP = opts?.maxProgrammes ?? 500_000;

  CHANNEL_BLOCK_RE.lastIndex = 0;
  for (let m; (m = CHANNEL_BLOCK_RE.exec(buffer)); ) {
    indexChannel(index, m[1]!, m[2]!);
  }

  const closeTag = "</programme>";
  let consumed = 0;
  let searchFrom = 0;
  while (index.size < maxP) {
    const closeIdx = buffer.indexOf(closeTag, searchFrom);
    if (closeIdx === -1) break;
    const openIdx = buffer.lastIndexOf("<programme", closeIdx);
    if (openIdx < consumed) {
      searchFrom = closeIdx + closeTag.length;
      continue;
    }
    const block = buffer.slice(openIdx, closeIdx + closeTag.length);
    parseProgrammeBlock(index, block, cutoff, horizon, maxP);
    consumed = closeIdx + closeTag.length;
    searchFrom = consumed;
  }

  const openCarry = buffer.lastIndexOf("<programme", buffer.length);
  if (openCarry >= consumed) {
    return buffer.slice(openCarry);
  }
  return buffer.slice(consumed);
}

/** Parse a complete XMLTV string (tests + single-chunk ingest). */
export function parseXmltvChunk(
  index: XmltvCountryIndex,
  text: string,
  opts?: XmltvParseOptions
): void {
  drainXmltvBuffer(index, text, opts);
}

export function finalizeXmltvIndex(index: XmltvCountryIndex): void {
  void index;
}

export function channelHasProgrammeInWindow(
  index: XmltvCountryIndex,
  channelId: string,
  fromUnix: number,
  toUnix: number
): boolean {
  const slots = index.slots.get(channelId);
  if (!slots) return false;
  for (let i = 0; i < slots.length; i += 2) {
    const start = slots[i]!;
    const end = slots[i + 1]!;
    if (end >= fromUnix && start <= toUnix) return true;
  }
  return false;
}

export function programmesForChannel(
  index: XmltvCountryIndex,
  channelId: string,
  fromUnix: number,
  toUnix: number,
  limit: number
): XmltvProgramme[] {
  const slots = index.slots.get(channelId);
  const titles = index.titleIdx.get(channelId);
  if (!slots || !titles) return [];
  const out: XmltvProgramme[] = [];
  for (let i = 0, pi = 0; i < slots.length; i += 2, pi++) {
    const start = slots[i]!;
    const end = slots[i + 1]!;
    if (end < fromUnix || start > toUnix) continue;
    const ti = titles[pi] ?? 0xffff;
    const title = ti === 0xffff ? "" : (index.titlePool[ti] ?? "");
    if (!title) continue;
    out.push({ channelId, start, end, title });
    if (out.length >= limit) break;
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

/** Feed streaming response body into an index. */
export async function parseXmltvStream(
  body: ReadableStream<Uint8Array>,
  country: string,
  opts?: XmltvParseOptions
): Promise<XmltvCountryIndex> {
  const index = createEmptyXmltvIndex(country);
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let carry = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      carry = drainXmltvBuffer(index, carry + chunk, opts);
    }
    if (carry) drainXmltvBuffer(index, carry, opts);
  } finally {
    reader.releaseLock();
  }

  finalizeXmltvIndex(index);
  return index;
}