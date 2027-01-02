import type { Readable } from "node:stream";
import {
  createM3uCatalogBuildScratch,
  estimateM3uColumnsBytesPerStream,
  finalizeM3uCatalogColumns,
  internM3uIcon,
  m3uCatalogStreamCount,
  materializeM3uLiveStream,
  pushM3uCatalogRow,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import { resolveM3uDirectSource } from "@/lib/m3u-direct-source";
import type { Category, LiveStream } from "@/lib/xtream-types";
import { yieldToMain } from "@/lib/yield-to-main";

export { resolveM3uDirectSource } from "@/lib/m3u-direct-source";

export type M3uParsedChannel = {
  name: string;
  groupTitle: string;
  streamUrl: string;
  tvgId?: string;
  tvgName?: string;
  tvgLogo?: string;
  isVod: boolean;
};

export type M3uParseStats = {
  lineCount: number;
  liveCount: number;
  vodSkipped: number;
  invalidLines: number;
  truncatedLiveCount?: number;
};

export type M3uParseResult = {
  channels: M3uParsedChannel[];
  stats: M3uParseStats;
};

export type M3uLiveCatalogSlice = {
  columns: M3uCatalogColumnsV1;
  stats: M3uParseStats;
};

async function* iterateBinaryLines(
  input: Readable
): AsyncGenerator<Buffer, void, unknown> {
  let carry = Buffer.alloc(0);
  for await (const chunk of input) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array);
    const data =
      carry.length > 0 ? Buffer.concat([carry, buf]) : buf;
    carry = Buffer.alloc(0);
    let start = 0;
    for (let i = 0; i < data.length; i++) {
      if (data[i] === 0x0a) {
        let end = i;
        if (end > start && data[end - 1] === 0x0d) end -= 1;
        yield data.subarray(start, end);
        start = i + 1;
      }
    }
    if (start < data.length) {
      carry = Buffer.from(data.subarray(start));
    }
  }
  if (carry.length > 0) yield carry;
}

const lineDecoder = new TextDecoder();
function decodeLine(buf: Buffer): string {
  return lineDecoder.decode(buf);
}

function trimAsciiWs(buf: Buffer): Buffer {
  let s = 0;
  let e = buf.length;
  while (s < e && (buf[s]! <= 0x20 || buf[s] === 0x7f)) s += 1;
  while (e > s && (buf[e - 1]! <= 0x20 || buf[e - 1] === 0x7f)) e -= 1;
  return s === 0 && e === buf.length ? buf : buf.subarray(s, e);
}

function lineStartsWith(buf: Buffer, prefix: string): boolean {
  if (buf.length < prefix.length) return false;
  for (let i = 0; i < prefix.length; i++) {
    if (buf[i] !== prefix.charCodeAt(i)) return false;
  }
  return true;
}

export function expandLiveStreamsForPlayback(
  streams: LiveStream[],
  m3uStreamUrlPrefix?: string
): LiveStream[] {
  if (!m3uStreamUrlPrefix?.trim()) return streams;
  const prefix = m3uStreamUrlPrefix;
  return streams.map((s) => {
    const full = resolveM3uDirectSource(s.direct_source, prefix);
    if (full === s.direct_source) return s;
    return { ...s, direct_source: full };
  });
}

const VOD_PATH_RE = /\/(movie|series|vod)\//i;
const VOD_EXT_RE = /\.(mp4|mkv|avi|webm|mov)(\?|#|$)/i;
const PARSE_YIELD_EVERY = 4_000;

class StringIntern {
  private readonly byKey = new Map<string, string>();

  text(value: string): string {
    const hit = this.byKey.get(value);
    if (hit !== undefined) return hit;
    this.byKey.set(value, value);
    return value;
  }
}

export function m3uEntryLooksLikeVod(streamUrl: string): boolean {
  const path = streamUrl.split(/[?#]/)[0];
  return VOD_PATH_RE.test(path) || VOD_EXT_RE.test(path);
}

function readExtinfAttr(attrPart: string, keys: readonly string[]): string | undefined {
  for (const key of keys) {
    const needle = `${key}="`;
    const start = attrPart.indexOf(needle);
    if (start < 0) continue;
    const from = start + needle.length;
    const end = attrPart.indexOf('"', from);
    if (end > from) return attrPart.slice(from, end);
  }
  return undefined;
}

function parseExtinfLine(line: string): {
  displayName: string;
  groupTitle: string;
  tvgLogo?: string;
} | null {
  const hash = line.indexOf("#EXTINF:");
  if (hash < 0) return null;
  const body = line.slice(hash + "#EXTINF:".length).trim();
  const comma = body.lastIndexOf(",");
  const attrPart = comma >= 0 ? body.slice(0, comma).trim() : body;
  let displayName = comma >= 0 ? body.slice(comma + 1).trim() : "";

  const tvgName = readExtinfAttr(attrPart, ["tvg-name", "tvg_name"]);
  const groupRaw =
    readExtinfAttr(attrPart, ["group-title", "group_title"]) ?? "Uncategorized";
  const tvgLogo = readExtinfAttr(attrPart, ["tvg-logo", "tvg_logo"]);

  if (!displayName) displayName = tvgName ?? "Channel";

  return {
    displayName,
    groupTitle: groupRaw.trim() || "Uncategorized",
    tvgLogo,
  };
}

function isStreamUrlLine(line: string): boolean {
  if (!line || line.startsWith("#")) return false;
  return /^https?:\/\//i.test(line);
}

export type M3uParseMemoryPeak = {
  baselineHeap: number;
  baselineRss: number;
  peakHeapDelta: number;
  peakRssDelta: number;
};

export type M3uPlaylistParseOptions = {
  signal?: AbortSignal;
  maxLiveEntries?: number;
  expectedLiveEntries?: number;
  memoryPeak?: M3uParseMemoryPeak;
};

function noteM3uParseMemoryPeak(opts: M3uPlaylistParseOptions | undefined): void {
  const peak = opts?.memoryPeak;
  if (!peak) return;
  const m = process.memoryUsage();
  const heapDelta = m.heapUsed - peak.baselineHeap;
  const rssDelta = m.rss - peak.baselineRss;
  if (heapDelta > peak.peakHeapDelta) peak.peakHeapDelta = heapDelta;
  if (rssDelta > peak.peakRssDelta) peak.peakRssDelta = rssDelta;
}

/**
 * Stream-parse M3U into compact columnar catalog (no per-row LiveStream objects).
 */
export async function buildM3uLiveCatalogFromStream(
  input: Readable,
  opts?: M3uPlaylistParseOptions
): Promise<M3uLiveCatalogSlice> {
  const signal = opts?.signal;
  const maxLive =
    opts?.maxLiveEntries != null && opts.maxLiveEntries > 0
      ? opts.maxLiveEntries
      : Number.POSITIVE_INFINITY;

  const intern = new StringIntern();
  const stats: M3uParseStats = {
    lineCount: 0,
    liveCount: 0,
    vodSkipped: 0,
    invalidLines: 0,
  };

  const expected =
    opts?.expectedLiveEntries != null && opts.expectedLiveEntries > 0
      ? Math.floor(opts.expectedLiveEntries)
      : 0;
  if (opts?.memoryPeak) {
    const m = process.memoryUsage();
    opts.memoryPeak.baselineHeap = m.heapUsed;
    opts.memoryPeak.baselineRss = m.rss;
    opts.memoryPeak.peakHeapDelta = 0;
    opts.memoryPeak.peakRssDelta = 0;
  }
  const scratch = createM3uCatalogBuildScratch(expected);

  const categories: Category[] = [];
  const groupToCategoryIndex = new Map<string, number>();
  const categoryIdByIndex: string[] = [];
  const countByCategoryId: Record<string, number> = {};

  let sawHeader = false;
  let pendingExtinf: ReturnType<typeof parseExtinfLine> = null;
  let nextCategoryNum = 1;
  let nextStreamId = 1;
  let liveSinceYield = 0;
  let writeIndex = 0;

  let stopped = false;
  const bodyAbort =
    maxLive < Number.POSITIVE_INFINITY ? new AbortController() : null;
  const parseSignal =
    bodyAbort && signal
      ? AbortSignal.any([signal, bodyAbort.signal])
      : bodyAbort?.signal ?? signal;
  const stopEarly = (): void => {
    stopped = true;
    bodyAbort?.abort();
    if (typeof input.destroy === "function") {
      input.destroy();
    }
  };

  try {
    for await (const rawLine of iterateBinaryLines(input)) {
      if (stopped) break;
      if (parseSignal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      stats.lineCount += 1;
      const lineBuf = trimAsciiWs(rawLine);
      if (lineBuf.length === 0) continue;

      if (lineStartsWith(lineBuf, "#EXTM3U")) {
        sawHeader = true;
        continue;
      }

      if (lineStartsWith(lineBuf, "#EXTINF:")) {
        pendingExtinf = parseExtinfLine(decodeLine(lineBuf));
        if (!pendingExtinf) stats.invalidLines += 1;
        continue;
      }

      const lineText = decodeLine(lineBuf);
      if (isStreamUrlLine(lineText)) {
        const info = pendingExtinf;
        pendingExtinf = null;
        if (!info) {
          stats.invalidLines += 1;
          continue;
        }
        const streamUrl = lineText;
        if (m3uEntryLooksLikeVod(streamUrl)) {
          stats.vodSkipped += 1;
          continue;
        }

        const groupTitle = intern.text(info.groupTitle);
        let categoryIndex = groupToCategoryIndex.get(groupTitle);
        let categoryId: string;
        if (categoryIndex === undefined) {
          categoryIndex = categories.length;
          categoryId = String(nextCategoryNum++);
          groupToCategoryIndex.set(groupTitle, categoryIndex);
          categoryIdByIndex[categoryIndex] = categoryId;
          categories.push({
            category_id: categoryId,
            category_name: groupTitle,
            parent_id: 0,
          });
          countByCategoryId[categoryId] = 0;
        } else {
          categoryId = categoryIdByIndex[categoryIndex]!;
        }

        nextStreamId += 1;
        const iconIndex = internM3uIcon(scratch, info.tvgLogo ?? "");
        if (expected > 0) {
          pushM3uCatalogRow(
            scratch,
            {
              name: info.displayName,
              path: streamUrl,
              categoryIndex,
              iconIndex,
            },
            writeIndex++
          );
        } else {
          pushM3uCatalogRow(scratch, {
            name: info.displayName,
            path: streamUrl,
            categoryIndex,
            iconIndex,
          });
        }
        countByCategoryId[categoryId] = (countByCategoryId[categoryId] ?? 0) + 1;
        stats.liveCount += 1;
        liveSinceYield += 1;

        if (stats.liveCount >= maxLive) {
          stopEarly();
          break;
        }

        if (liveSinceYield >= PARSE_YIELD_EVERY) {
          liveSinceYield = 0;
          noteM3uParseMemoryPeak(opts);
          await yieldToMain();
          noteM3uParseMemoryPeak(opts);
        }
        continue;
      }

      if (lineBuf[0] !== 0x23) {
        stats.invalidLines += 1;
      }
    }
  } catch (e) {
    if (!stopped) throw e;
  }

  if (!sawHeader && stats.liveCount === 0) {
    stats.invalidLines += 1;
  }

  if (expected > 0) {
    scratch.cat.length = writeIndex;
    scratch.icon.length = writeIndex;
  }

  const columns = finalizeM3uCatalogColumns(
    { categories, countByCategoryId },
    scratch
  );
  noteM3uParseMemoryPeak(opts);

  return { columns, stats };
}

export async function parseM3uPlaylistStream(
  input: Readable,
  opts?: M3uPlaylistParseOptions
): Promise<M3uParseResult> {
  const built = await buildM3uLiveCatalogFromStream(input, opts);
  const columns = built.columns;
  const channels: M3uParsedChannel[] = [];
  for (let i = 0; i < m3uCatalogStreamCount(columns); i++) {
    const streamId = i + 1;
    const row = materializeM3uLiveStream(columns, streamId);
    if (!row) continue;
    const cat = columns.categories[columns.cat[i]!];
    channels.push({
      name: row.name,
      groupTitle: cat?.category_name ?? "Uncategorized",
      streamUrl: resolveM3uDirectSource(row.direct_source, columns.m3uStreamUrlPrefix),
      tvgLogo: row.stream_icon || undefined,
      isVod: false,
    });
  }
  return { channels, stats: built.stats };
}

export function estimateM3uCatalogBytesPerStream(
  columns: M3uCatalogColumnsV1
): number {
  return estimateM3uColumnsBytesPerStream(columns);
}