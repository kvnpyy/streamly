/**
 * Incremental XMLTV parser for large country files (no DOM, bounded buffer).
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
  /** Stop after this many programme rows (safety valve). */
  maxProgrammes?: number;
};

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

export type XmltvCountryIndex = {
  country: string;
  loadedAt: number;
  byName: Map<string, string[]>;
  /** XMLTV channel id → normalised display name. */
  byChannelId: Map<string, string>;
  /** iptv-org / tvg ids often match XMLTV channel id keys. */
  programmes: Map<string, XmltvProgramme[]>;
  size: number;
};

const CHANNEL_RE =
  /<channel\s+id="([^"]+)">\s*<display-name[^>]*>([^<]*)<\/display-name>/g;
const PROGRAMME_RE =
  /<programme\s+channel="([^"]+)"\s+start="([^"]+)"\s+stop="([^"]+)"[^>]*>([\s\S]*?)<\/programme>/g;

export function createEmptyXmltvIndex(country: string): XmltvCountryIndex {
  return {
    country,
    loadedAt: Date.now(),
    byName: new Map(),
    byChannelId: new Map(),
    programmes: new Map(),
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
  if (arr) arr.push(id);
  else index.byName.set(norm, [id]);
}

function indexProgramme(
  index: XmltvCountryIndex,
  channelId: string,
  start: number,
  end: number,
  title: string,
  description: string | undefined,
  cutoff: number,
  horizon: number
): boolean {
  if (!start || !end || end < cutoff || start > horizon) return false;
  if (!index.byChannelId.has(channelId)) return false;
  const programme: XmltvProgramme = {
    channelId,
    start,
    end,
    title,
    description,
  };
  const list = index.programmes.get(channelId);
  if (list) list.push(programme);
  else index.programmes.set(channelId, [programme]);
  index.size += 1;
  return true;
}

/** Parse a complete XMLTV string chunk (can be called repeatedly with append). */
export function parseXmltvChunk(
  index: XmltvCountryIndex,
  text: string,
  opts?: XmltvParseOptions
): void {
  const now = Math.floor(Date.now() / 1000);
  const past = opts?.pastWindowS ?? 2 * 60 * 60;
  const future = opts?.futureWindowS ?? 24 * 60 * 60;
  const cutoff = now - past;
  const horizon = now + future;
  const maxP = opts?.maxProgrammes ?? 500_000;

  CHANNEL_RE.lastIndex = 0;
  for (let m; (m = CHANNEL_RE.exec(text)); ) {
    indexChannel(index, m[1]!, m[2]!);
  }

  PROGRAMME_RE.lastIndex = 0;
  for (let m; (m = PROGRAMME_RE.exec(text)); ) {
    if (index.size >= maxP) break;
    const start = parseXmltvDate(m[2]!);
    const end = parseXmltvDate(m[3]!);
    const inner = m[4]!;
    const tMatch = inner.match(/<title[^>]*>([\s\S]*?)<\/title>/);
    if (!tMatch) continue;
    const title = decodeEntities(tMatch[1]!).trim();
    if (!title) continue;
    const dMatch = inner.match(/<desc[^>]*>([\s\S]*?)<\/desc>/);
    const description = dMatch
      ? decodeEntities(dMatch[1]!).trim()
      : undefined;
    indexProgramme(index, m[1]!, start, end, title, description, cutoff, horizon);
  }
}

/** Sort programme lists after streaming ingest. */
export function finalizeXmltvIndex(index: XmltvCountryIndex): void {
  for (const list of index.programmes.values()) {
    list.sort((a, b) => a.start - b.start);
  }
}

const TAIL_KEEP = 256;

/** Feed streaming response body into an index. */
export async function parseXmltvStream(
  body: ReadableStream<Uint8Array>,
  country: string,
  opts?: XmltvParseOptions
): Promise<XmltvCountryIndex> {
  const index = createEmptyXmltvIndex(country);
  const reader = body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: false });
  let tail = "";

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      const chunk = decoder.decode(value, { stream: true });
      const text = tail + chunk;
      const safeEnd = Math.max(0, text.length - TAIL_KEEP);
      if (safeEnd > 0) {
        parseXmltvChunk(index, text.slice(0, safeEnd), opts);
      }
      tail = text.slice(safeEnd);
    }
    if (tail) parseXmltvChunk(index, tail, opts);
  } finally {
    reader.releaseLock();
  }

  finalizeXmltvIndex(index);
  return index;
}