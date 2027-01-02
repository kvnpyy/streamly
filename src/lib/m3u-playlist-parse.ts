import type { Readable } from "node:stream";
import { StringDecoder } from "node:string_decoder";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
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
  categories: Category[];
  streams: LiveStream[];
  countByCategoryId: Record<string, number>;
  streamIdsByCategory: Record<string, number[]>;
  stats: M3uParseStats;
  m3uStreamUrlPrefix?: string;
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

const MIN_M3U_URL_PREFIX = 20;

export function compressM3uStreamDirectSources(
  streams: LiveStream[]
): string | undefined {
  if (streams.length < 2) return undefined;
  let prefix = streams[0]!.direct_source ?? "";
  if (!prefix.startsWith("http")) return undefined;
  for (let i = 1; i < streams.length; i++) {
    const url = streams[i]!.direct_source ?? "";
    while (prefix && !url.startsWith(prefix)) {
      prefix = prefix.slice(0, -1);
    }
    if (!prefix) return undefined;
  }
  if (prefix.length < MIN_M3U_URL_PREFIX) return undefined;
  for (const row of streams) {
    const ds = row.direct_source ?? "";
    row.direct_source = ds.slice(prefix.length);
  }
  return prefix;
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
const LIVE_ADDED_SENTINEL = "";
const PARSE_YIELD_EVERY = 4_000;

const EMPTY_LOGO = "";

class StringIntern {
  private readonly byKey = new Map<string, string>();
  private readonly logoHostByKey = new Map<string, string>();

  text(value: string): string {
    const hit = this.byKey.get(value);
    if (hit !== undefined) return hit;
    this.byKey.set(value, value);
    return value;
  }

  /** Reuse one string object per logo URL; also dedupe identical hostnames for metrics. */
  logoUrl(raw: string | undefined): string {
    if (!raw) return EMPTY_LOGO;
    const trimmed = raw.trim();
    if (!trimmed) return EMPTY_LOGO;
    const hit = this.byKey.get(trimmed);
    if (hit !== undefined) return hit;
    try {
      const host = new URL(trimmed).hostname.toLowerCase();
      if (!this.logoHostByKey.has(host)) {
        this.logoHostByKey.set(host, host);
      }
    } catch {
      /* absolute URLs only in fixtures */
    }
    this.byKey.set(trimmed, trimmed);
    return trimmed;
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
  tvgId?: string;
  tvgLogo?: string;
} | null {
  const hash = line.indexOf("#EXTINF:");
  if (hash < 0) return null;
  const body = line.slice(hash + "#EXTINF:".length).trim();
  const comma = body.lastIndexOf(",");
  const attrPart = comma >= 0 ? body.slice(0, comma).trim() : body;
  let displayName = comma >= 0 ? body.slice(comma + 1).trim() : "";

  const tvgName = readExtinfAttr(attrPart, ["tvg-name", "tvg_name"]);
  const tvgId = readExtinfAttr(attrPart, ["tvg-id", "tvg_id"]);
  const groupRaw =
    readExtinfAttr(attrPart, ["group-title", "group_title"]) ?? "Uncategorized";
  const tvgLogo = readExtinfAttr(attrPart, ["tvg-logo", "tvg_logo"]);

  if (!displayName) displayName = tvgName ?? "Channel";

  return {
    displayName,
    groupTitle: groupRaw.trim() || "Uncategorized",
    tvgId,
    tvgLogo,
  };
}

function isStreamUrlLine(line: string): boolean {
  if (!line || line.startsWith("#")) return false;
  return /^https?:\/\//i.test(line);
}

export type M3uPlaylistParseOptions = {
  signal?: AbortSignal;
  /** Stop after this many live entries (for lightweight verify). */
  maxLiveEntries?: number;
  /** Pre-size the streams array (plain M3U perf / known limits). */
  expectedLiveEntries?: number;
};

/**
 * Stream-parse M3U into live catalog records in one pass — no intermediate channel array.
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

  const categories: Category[] = [];
  const groupToCategoryId = new Map<string, string>();
  const streams: LiveStream[] = [];
  let streamWrite = 0;
  const expected =
    opts?.expectedLiveEntries != null && opts.expectedLiveEntries > 0
      ? Math.floor(opts.expectedLiveEntries)
      : 0;
  if (expected > 0) {
    streams.length = expected;
  }
  const countByCategoryId: Record<string, number> = {};

  let sawHeader = false;
  let pendingExtinf: ReturnType<typeof parseExtinfLine> = null;
  let nextCategoryNum = 1;
  let nextStreamId = 1;
  let liveSinceYield = 0;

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
        let categoryId = groupToCategoryId.get(groupTitle);
        if (!categoryId) {
          categoryId = String(nextCategoryNum++);
          groupToCategoryId.set(groupTitle, categoryId);
          categories.push({
            category_id: categoryId,
            category_name: groupTitle,
            parent_id: 0,
          });
          countByCategoryId[categoryId] = 0;
        }

        const streamId = nextStreamId++;
        const icon = intern.logoUrl(info.tvgLogo);
        const row: LiveStream = {
          num: streamId,
          name: info.displayName,
          stream_type: "live",
          stream_id: streamId,
          stream_icon: icon,
          added: LIVE_ADDED_SENTINEL,
          category_id: categoryId,
          tv_archive: 0,
          direct_source: line,
        };
        if (expected > 0) {
          streams[streamWrite++] = row;
        } else {
          streams.push(row);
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
          await yieldToMain();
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
    streams.length = streamWrite;
  }
  const m3uStreamUrlPrefix = compressM3uStreamDirectSources(streams);
  const streamIdsByCategory = buildStreamIdsByCategory(streams);

  return {
    categories,
    streams,
    countByCategoryId,
    streamIdsByCategory,
    stats,
    m3uStreamUrlPrefix,
  };
}

/** @deprecated Use {@link buildM3uLiveCatalogFromStream} for catalog builds. */
export async function parseM3uPlaylistStream(
  input: Readable,
  opts?: M3uPlaylistParseOptions
): Promise<M3uParseResult> {
  const built = await buildM3uLiveCatalogFromStream(input, opts);
  const channels: M3uParsedChannel[] = built.streams.map((s) => ({
    name: s.name,
    groupTitle:
      built.categories.find((c) => c.category_id === s.category_id)
        ?.category_name ?? "Uncategorized",
    streamUrl: s.direct_source ?? "",
    tvgId: s.epg_channel_id,
    tvgLogo: s.stream_icon || undefined,
    isVod: false,
  }));
  return { channels, stats: built.stats };
}

export function estimateM3uCatalogBytesPerStream(streams: LiveStream[]): number {
  if (streams.length === 0) return 0;
  const sample = streams.length > 256 ? streams.slice(0, 256) : streams;
  const bytes = Buffer.byteLength(JSON.stringify(sample), "utf8");
  return bytes / sample.length;
}