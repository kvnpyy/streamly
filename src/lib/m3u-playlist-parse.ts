import type { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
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
import type { Category, LiveStream } from "@/lib/xtream-types";
import { yieldToMain } from "@/lib/yield-to-main";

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

async function* iterateUtf8Lines(
  input: Readable
): AsyncGenerator<string, void, unknown> {
  const decoder = new StringDecoder("utf8");
  let pending = "";
  for await (const chunk of input) {
    pending += decoder.write(
      typeof chunk === "string"
        ? chunk
        : Buffer.isBuffer(chunk)
          ? chunk
          : Buffer.from(chunk as Uint8Array)
    );
    let nl = pending.indexOf("\n");
    while (nl >= 0) {
      let line = pending.slice(0, nl);
      pending = pending.slice(nl + 1);
      if (line.endsWith("\r")) line = line.slice(0, -1);
      yield line;
      nl = pending.indexOf("\n");
    }
  }
  pending += decoder.end();
  pending = pending.trimEnd();
  if (pending.length > 0) {
    if (pending.endsWith("\r")) pending = pending.slice(0, -1);
    yield pending;
  }
}

export function resolveM3uDirectSource(
  directSource: string | undefined,
  m3uStreamUrlPrefix?: string
): string {
  const ds = directSource?.trim() ?? "";
  if (!ds) return "";
  if (/^https?:\/\//i.test(ds)) return ds;
  const prefix = m3uStreamUrlPrefix?.trim() ?? "";
  return prefix ? `${prefix}${ds}` : ds;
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
const PARSE_YIELD_EVERY = 1_000;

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
  const stopEarly = (): void => {
    stopped = true;
    if (typeof input.destroy === "function") {
      input.destroy();
    }
  };

  try {
    for await (const rawLine of iterateUtf8Lines(input)) {
      if (stopped) break;
      if (signal?.aborted) {
        throw new DOMException("Aborted", "AbortError");
      }
      stats.lineCount += 1;
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("#EXTM3U")) {
        sawHeader = true;
        continue;
      }

      if (line.startsWith("#EXTINF:")) {
        pendingExtinf = parseExtinfLine(line);
        if (!pendingExtinf) stats.invalidLines += 1;
        continue;
      }

      if (isStreamUrlLine(line)) {
        const info = pendingExtinf;
        pendingExtinf = null;
        if (!info) {
          stats.invalidLines += 1;
          continue;
        }
        if (m3uEntryLooksLikeVod(line)) {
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
              path: line,
              categoryIndex,
              iconIndex,
            },
            writeIndex++
          );
        } else {
          pushM3uCatalogRow(scratch, {
            name: info.displayName,
            path: line,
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

      if (!line.startsWith("#")) {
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