import type { Readable } from "node:stream";
import { createInterface } from "node:readline";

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
};

export type M3uParseResult = {
  channels: M3uParsedChannel[];
  stats: M3uParseStats;
};

const VOD_PATH_RE = /\/(movie|series|vod)\//i;
const VOD_EXT_RE = /\.(mp4|mkv|avi|webm|mov)(\?|#|$)/i;

export function m3uEntryLooksLikeVod(streamUrl: string): boolean {
  const path = streamUrl.split(/[?#]/)[0];
  return VOD_PATH_RE.test(path) || VOD_EXT_RE.test(path);
}

function parseExtinfLine(line: string): {
  displayName: string;
  attrs: Record<string, string>;
} | null {
  const hash = line.indexOf("#EXTINF:");
  if (hash < 0) return null;
  const body = line.slice(hash + "#EXTINF:".length).trim();
  const comma = body.lastIndexOf(",");
  const attrPart = comma >= 0 ? body.slice(0, comma).trim() : body;
  const displayName = comma >= 0 ? body.slice(comma + 1).trim() : "";

  const attrs: Record<string, string> = {};
  const attrRe = /([\w-]+)="([^"]*)"/g;
  let m: RegExpExecArray | null;
  while ((m = attrRe.exec(attrPart)) !== null) {
    attrs[m[1]] = m[2];
  }

  const name =
    displayName ||
    attrs["tvg-name"] ||
    attrs["tvg_name"] ||
    "Channel";

  return { displayName: name, attrs };
}

function isStreamUrlLine(line: string): boolean {
  if (!line || line.startsWith("#")) return false;
  return /^https?:\/\//i.test(line);
}

/**
 * Stream-parse an M3U body line-by-line (no full-file string concat).
 */
export async function parseM3uPlaylistStream(
  input: Readable,
  opts?: { signal?: AbortSignal }
): Promise<M3uParseResult> {
  const signal = opts?.signal;
  const channels: M3uParsedChannel[] = [];
  const stats: M3uParseStats = {
    lineCount: 0,
    liveCount: 0,
    vodSkipped: 0,
    invalidLines: 0,
  };

  let sawHeader = false;
  let pendingExtinf: ReturnType<typeof parseExtinfLine> = null;

  const rl = createInterface({ input, crlfDelay: Infinity });

  try {
    for await (const rawLine of rl) {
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
        const groupTitle =
          info.attrs["group-title"] ||
          info.attrs["group_title"] ||
          "Uncategorized";
        if (m3uEntryLooksLikeVod(line)) {
          stats.vodSkipped += 1;
          continue;
        }
        channels.push({
          name: info.displayName,
          groupTitle,
          streamUrl: line,
          tvgId: info.attrs["tvg-id"] || info.attrs["tvg_id"],
          tvgName: info.attrs["tvg-name"] || info.attrs["tvg_name"],
          tvgLogo: info.attrs["tvg-logo"] || info.attrs["tvg_logo"],
          isVod: false,
        });
        stats.liveCount += 1;
        continue;
      }

      if (!line.startsWith("#")) {
        stats.invalidLines += 1;
      }
    }
  } finally {
    rl.close();
  }

  if (!sawHeader && channels.length === 0) {
    stats.invalidLines += 1;
  }

  return { channels, stats };
}