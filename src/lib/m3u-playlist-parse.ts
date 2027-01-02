import type { Readable } from "node:stream";
import {
  createM3uCatalogBuildScratch,
  estimateM3uColumnsBytesPerStream,
  finalizeM3uCatalogColumns,
  m3uCatalogStreamCount,
  materializeM3uLiveStream,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import { resolveM3uDirectSource } from "@/lib/m3u-direct-source";
import {
  ingestExtinfLine,
  ingestUrlLine,
  isExtinfLine,
  isExtm3uLine,
  M3uPlaylistByteScanner,
  GroupTitleIntern,
  type M3uByteCatalogSink,
  type PendingExtinf,
} from "@/lib/m3u-playlist-scan-bytes";
import type { LiveStream } from "@/lib/xtream-types";
import { M3uCountryIsoByteMemo } from "@/lib/m3u-country-iso-memo";
import { yieldToMain } from "@/lib/yield-to-main";

export { resolveM3uDirectSource } from "@/lib/m3u-direct-source";
export {
  parseExtinfLineBytes,
  m3uEntryLooksLikeVodBytes,
  utf8BytesToString,
} from "@/lib/m3u-playlist-scan-bytes";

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
const READ_CHUNK = 64 * 1024;

export function m3uEntryLooksLikeVod(streamUrl: string): boolean {
  const path = streamUrl.split(/[?#]/)[0];
  return VOD_PATH_RE.test(path) || VOD_EXT_RE.test(path);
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
  /** Default true. Set false to benchmark main-line parse cost (no ISO column work). */
  resolveChannelCountryIso?: boolean;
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

/** Shared stream consumer for production + reference parser benchmarks. */
export async function consumeM3uPlaylistReadable(
  input: Readable,
  onChunk: (chunk: Buffer) => void | Promise<void>,
  signal?: AbortSignal
): Promise<void> {
  input.pause();
  await new Promise<void>((resolve, reject) => {
    let paused = false;
    let ended = false;

    const pump = () => {
      if (signal?.aborted) {
        reject(new DOMException("Aborted", "AbortError"));
        return;
      }
      if (paused) return;
      try {
        let chunk: Buffer | string | null;
        while (!paused && (chunk = input.read(READ_CHUNK)) !== null) {
          const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
          const maybe = onChunk(buf);
          if (maybe instanceof Promise) {
            paused = true;
            input.pause();
            void maybe
              .then(() => {
                paused = false;
                if (ended) resolve();
                else {
                  input.resume();
                  pump();
                }
              })
              .catch(reject);
            return;
          }
        }
        if (ended && !paused) resolve();
      } catch (e) {
        reject(e);
      }
    };

    input.on("readable", pump);
    input.on("end", () => {
      ended = true;
      if (!paused) resolve();
    });
    input.on("error", reject);
    input.resume();
    pump();
  });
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

  const sink: M3uByteCatalogSink = {
    stats: {
      lineCount: 0,
      liveCount: 0,
      vodSkipped: 0,
      invalidLines: 0,
    },
    resolveChannelCountryIso: opts?.resolveChannelCountryIso !== false,
    countryIsoMemo:
      opts?.resolveChannelCountryIso === false
        ? undefined
        : new M3uCountryIsoByteMemo(),
    scratch: createM3uCatalogBuildScratch(expected),
    categories: [],
    groupToCategoryIndex: new Map(),
    categoryIdByIndex: [],
    countByCategoryId: {},
    intern: new GroupTitleIntern(),
    nextCategoryNum: 1,
    sawHeader: false,
    expected,
    writeIndex: 0,
  };

  const scanner = new M3uPlaylistByteScanner();
  let pending: PendingExtinf | null = null;
  let stopped = false;
  let liveSinceYield = 0;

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

  const processLine = (lineBuf: Buffer, start: number, end: number): void => {
    if (stopped) return;
    if (parseSignal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    sink.stats.lineCount += 1;
    if (start >= end) return;

    if (isExtm3uLine(lineBuf, start, end)) {
      sink.sawHeader = true;
      return;
    }
    if (isExtinfLine(lineBuf, start, end)) {
      pending = ingestExtinfLine(sink, lineBuf, start, end);
      return;
    }
    const urlHit = ingestUrlLine(sink, lineBuf, start, end, pending, {
      maxLive,
      onLiveRow: () => {
        liveSinceYield += 1;
      },
    });
    pending = urlHit.pending;
    if (urlHit.done) {
      stopEarly();
    }
  };

  try {
    await consumeM3uPlaylistReadable(
      input,
      async (chunk) => {
        scanner.feed(chunk, processLine);
        if (liveSinceYield >= PARSE_YIELD_EVERY) {
          liveSinceYield = 0;
          noteM3uParseMemoryPeak(opts);
          await yieldToMain();
          noteM3uParseMemoryPeak(opts);
        }
      },
      parseSignal
    );
    if (!stopped) {
      scanner.flush(processLine);
    }
  } catch (e) {
    if (!stopped) throw e;
  }

  if (!sink.sawHeader && sink.stats.liveCount === 0) {
    sink.stats.invalidLines += 1;
  }

  if (expected > 0) {
    sink.scratch.cat.length = sink.writeIndex;
    sink.scratch.icon.length = sink.writeIndex;
    sink.scratch.countryIso.length = sink.writeIndex;
  }

  const columns = finalizeM3uCatalogColumns(
    {
      categories: sink.categories,
      countByCategoryId: sink.countByCategoryId,
    },
    sink.scratch
  );
  noteM3uParseMemoryPeak(opts);

  return { columns, stats: sink.stats };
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
      streamUrl: resolveM3uDirectSource(
        row.direct_source,
        columns.m3uStreamUrlPrefix
      ),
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