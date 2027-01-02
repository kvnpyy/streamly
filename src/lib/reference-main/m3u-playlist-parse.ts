/**
 * Frozen M3U catalog ingest matching origin/main (no tvg-country / tvg-id columns).
 * Used as the performance baseline in m3u-playlist-parse-50k-regression.test.ts — do not
 * "sync" with production scan-bytes unless the baseline test and auditor medians are re-run.
 */
import type { Readable } from "node:stream";
import {
  createM3uCatalogBuildScratch,
  finalizeM3uCatalogColumns,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import {
  consumeM3uPlaylistReadable,
  type M3uParseStats,
} from "@/lib/m3u-playlist-parse";
import { yieldToMain } from "@/lib/yield-to-main";
import {
  GroupTitleIntern,
  ingestExtinfLine,
  ingestUrlLine,
  isExtinfLine,
  isExtm3uLine,
  M3uPlaylistByteScanner,
  type M3uByteCatalogSink,
  type PendingExtinf,
} from "@/lib/reference-main/m3u-playlist-scan-bytes";

const PARSE_YIELD_EVERY = 4_000;

export type ReferenceM3uParseOptions = {
  maxLiveEntries?: number;
  expectedLiveEntries?: number;
};

export async function buildM3uLiveCatalogReferenceMain(
  input: Readable,
  opts?: ReferenceM3uParseOptions
): Promise<{ columns: M3uCatalogColumnsV1; stats: M3uParseStats }> {
  const maxLive =
    opts?.maxLiveEntries != null && opts.maxLiveEntries > 0
      ? opts.maxLiveEntries
      : Number.POSITIVE_INFINITY;
  const expected =
    opts?.expectedLiveEntries != null && opts.expectedLiveEntries > 0
      ? Math.floor(opts.expectedLiveEntries)
      : 0;

  const sink: M3uByteCatalogSink = {
    stats: {
      lineCount: 0,
      liveCount: 0,
      vodSkipped: 0,
      invalidLines: 0,
    },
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

  const stopEarly = (): void => {
    stopped = true;
    bodyAbort?.abort();
    if (typeof input.destroy === "function") {
      input.destroy();
    }
  };

  const processLine = (lineBuf: Buffer, start: number, end: number): void => {
    if (stopped) return;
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
    if (urlHit.done) stopEarly();
  };

  await consumeM3uPlaylistReadable(input, async (chunk) => {
    scanner.feed(chunk, processLine);
    if (liveSinceYield >= PARSE_YIELD_EVERY) {
      liveSinceYield = 0;
      await yieldToMain();
    }
  });
  if (!stopped) scanner.flush(processLine);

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
  return { columns, stats: sink.stats };
}