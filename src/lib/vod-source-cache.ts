import "server-only";

import crypto from "crypto";
import fsp from "fs/promises";
import path from "path";
import {
  diskFreeReserveBytes,
  evictionKeysForPressure,
  filesystemFreeBytes,
  reclaimDiskPressure,
  registerDiskReclaimer,
} from "@/lib/disk-pressure";
import { isNoSpaceError } from "@/lib/vod-transcode-disk-cache";
import { posixAdviseDontNeed } from "@/lib/posix-fadvise-dontneed";
import { processSingleton } from "@/lib/process-singleton";

const IPTV_UA_VOD = "VLC/3.0.20 LibVLC/3.0.20";

export type VodSourceStatus = {
  key: string;
  upstream: string;
  path: string;
  bytes: number;
  totalBytes: number | null;
  complete: boolean;
  error?: string;
  /** 0–100 when total known; otherwise estimate from start threshold. */
  pct: number;
};

type SourceEntry = {
  key: string;
  upstream: string;
  partialPath: string;
  finalPath: string;
  bytes: number;
  totalBytes: number | null;
  /** True when totalBytes came from Content-Length / Content-Range. */
  sizeAuthoritative: boolean;
  complete: boolean;
  error?: string;
  lastTouchAt: number;
  downloadPromise: Promise<void> | null;
  abort: AbortController | null;
};

const entries = processSingleton("vod-source:entries", () => new Map<string, SourceEntry>());
const entryInflight = processSingleton(
  "vod-source:entry-inflight",
  () => new Map<string, Promise<SourceEntry>>()
);
/** .partial files with a download writing into them right now. */
const writingPaths = processSingleton("vod-source:writing", () => new Set<string>());
let idleSweepTimer: ReturnType<typeof setInterval> | null = null;

function upstreamReferer(upstreamUrl: string): string {
  try {
    const u = new URL(upstreamUrl);
    return `${u.protocol}//${u.host}/`;
  } catch {
    return "";
  }
}

export function isVodSourceCacheEnabled(): boolean {
  if (process.env.STREAM_VOD_SOURCE_CACHE === "0") return false;
  if (process.env.STREAM_VOD_SOURCE_CACHE === "1") return true;
  return process.env.STREAM_VOD_TRANSCODE === "1";
}

/** Floor before ffmpeg starts — 10-bit HEVC needs more than a thin header. */
export const VOD_SOURCE_ENCODE_MIN_BYTES = 48_000_000;

export function vodSourceStartBytes(): number {
  const n = parseInt(process.env.STREAM_VOD_SOURCE_START_BYTES ?? "48000000", 10);
  return Number.isFinite(n) && n >= 1_000_000 && n <= 200_000_000 ? n : 48_000_000;
}

/** Bytes on disk before the encoder may start (ignores too-low env overrides). */
export function vodSourceEncodeStartBytes(): number {
  return Math.max(vodSourceStartBytes(), VOD_SOURCE_ENCODE_MIN_BYTES);
}

/**
 * How many local bytes we need before ffmpeg `-ss` is safe on a partial file.
 * Uses known total/duration bitrate when available; otherwise ~2.5 Mbps.
 */
export function estimateBytesForSeekSec(
  seekSec: number,
  opts?: { totalBytes?: number | null; durationSec?: number | null }
): number {
  const floor = vodSourceStartBytes();
  const s = Math.max(0, seekSec);
  if (s <= 0) return floor;
  const padSec = 60;
  const targetSec = s + padSec;
  const total = opts?.totalBytes;
  const dur = opts?.durationSec;
  if (
    typeof total === "number" &&
    total > 0 &&
    typeof dur === "number" &&
    dur > 30
  ) {
    return Math.max(floor, Math.ceil((total / dur) * targetSec));
  }
  return Math.max(floor, Math.ceil(targetSec * 320_000));
}

function sourceRoot(): string {
  return (
    process.env.STREAM_VOD_SOURCE_DIR?.trim() ||
    path.join(process.cwd(), ".cache", "vod-source")
  );
}

function sourceIdleMs(): number {
  // Long enough for pause / snack breaks without deleting the cached episode.
  const n = parseInt(process.env.STREAM_VOD_SOURCE_IDLE_MS ?? "10800000", 10);
  return Number.isFinite(n) && n >= 60_000 && n <= 86_400_000 ? n : 10_800_000;
}

function sourceIdleSweepMs(): number {
  const n = parseInt(process.env.STREAM_VOD_SOURCE_IDLE_SWEEP_MS ?? "60000", 10);
  return Number.isFinite(n) && n >= 15_000 && n <= 600_000 ? n : 60_000;
}

const DEFAULT_VOD_SOURCE_MAX_BYTES = 15_000_000_000;

/** Hard cap for downloaded episode files. Default 15 GB so a 72 GB VPS still has room for HLS cache. */
export function vodSourceMaxCacheBytes(
  raw = process.env.STREAM_VOD_SOURCE_MAX_BYTES
): number {
  const n = parseInt(raw ?? String(DEFAULT_VOD_SOURCE_MAX_BYTES), 10);
  return Number.isFinite(n) && n >= 2_000_000_000
    ? n
    : DEFAULT_VOD_SOURCE_MAX_BYTES;
}

export function vodSourceCacheKey(upstream: string): string {
  return crypto.createHash("sha256").update(upstream).digest("hex").slice(0, 32);
}

function statusFromEntry(entry: SourceEntry): VodSourceStatus {
  const filePath = entry.complete ? entry.finalPath : entry.partialPath;
  let pct = 0;
  if (entry.complete) {
    pct = 100;
  } else if (entry.totalBytes && entry.totalBytes > 0) {
    pct = Math.min(99, Math.round((entry.bytes / entry.totalBytes) * 100));
  } else {
    const start = vodSourceStartBytes();
    pct = Math.min(85, Math.round((entry.bytes / start) * 70));
  }
  return {
    key: entry.key,
    upstream: entry.upstream,
    path: filePath,
    bytes: entry.bytes,
    totalBytes: entry.totalBytes,
    complete: entry.complete,
    error: entry.error,
    pct,
  };
}

async function syncEntryBytes(entry: SourceEntry): Promise<void> {
  if (entry.complete) {
    try {
      const st = await fsp.stat(entry.finalPath);
      entry.bytes = st.size;
      entry.totalBytes = st.size;
    } catch {
      entry.complete = false;
    }
    return;
  }
  try {
    const st = await fsp.stat(entry.partialPath);
    entry.bytes = st.size;
  } catch {
    entry.bytes = 0;
  }
}

async function ensureEntry(upstream: string): Promise<SourceEntry> {
  const key = vodSourceCacheKey(upstream);
  const entry = entries.get(key);
  if (entry) {
    entry.lastTouchAt = Date.now();
    await syncEntryBytes(entry);
    return entry;
  }
  // Concurrent first requests must share one entry. Two entries for the same
  // file each started a download, and both appended into the .partial.
  let pending = entryInflight.get(key);
  if (!pending) {
    pending = createEntry(upstream, key).finally(() => entryInflight.delete(key));
    entryInflight.set(key, pending);
  }
  return pending;
}

async function createEntry(upstream: string, key: string): Promise<SourceEntry> {
  const root = sourceRoot();
  await mkdirSourceRoot(root);
  const partialPath = path.join(root, `${key}.partial`);
  const finalPath = path.join(root, `${key}.bin`);

  const entry: SourceEntry = {
    key,
    upstream,
    partialPath,
    finalPath,
    bytes: 0,
    totalBytes: null,
    sizeAuthoritative: false,
    complete: false,
    lastTouchAt: Date.now(),
    downloadPromise: null,
    abort: null,
  };

  for (const p of [finalPath, partialPath]) {
    if (await fileStartsWithErrorPage(p)) {
      await fsp.rm(p, { force: true }).catch(() => {});
    }
  }

  try {
    const st = await fsp.stat(finalPath);
    if (st.size > 0) {
      entry.complete = true;
      entry.bytes = st.size;
      entry.totalBytes = st.size;
      // On-disk .bin from a prior run — treat as authoritative until proven short.
      entry.sizeAuthoritative = true;
    }
  } catch {
    try {
      const st = await fsp.stat(partialPath);
      entry.bytes = st.size;
    } catch {
      /* fresh */
    }
  }

  const raced = entries.get(key);
  if (raced) return raced;
  entries.set(key, entry);
  ensureIdleSweepRunning();
  return entry;
}

function parseTotalFromContentRange(header: string | null): number | null {
  if (!header) return null;
  const m = /\/(\d+)\s*$/.exec(header);
  if (!m) return null;
  const n = parseInt(m[1]!, 10);
  return Number.isFinite(n) && n > 0 ? n : null;
}

const PROVIDER_ERROR_PAGE =
  "Your provider sent an error page instead of this episode. It may be at its connection limit; try again in a moment.";

/** Panels like XUI answer a busy or blocked line with an HTML page and status 200. */
export function bytesLookLikeErrorPage(head: Uint8Array): boolean {
  const text = Buffer.from(head.subarray(0, 64)).toString("latin1").trimStart();
  return /^<(!doctype|html|head|body|\?xml)/i.test(text);
}

/** False when the first bytes are not any container ffmpeg could open. */
export function sourceHeadLooksPlayable(head: Uint8Array): boolean {
  if (head.length < 12) return true;
  const b = Buffer.from(head);
  if (b.readUInt32BE(0) === 0x1a45dfa3) return true; // Matroska / WebM
  if (b.toString("latin1", 4, 8) === "ftyp") return true; // MP4 / MOV
  if (b.toString("latin1", 0, 4) === "RIFF") return true; // AVI
  if (b[0] === 0x47 && (b.length < 189 || b[188] === 0x47)) return true; // MPEG-TS
  if (b.toString("latin1", 0, 3) === "FLV") return true;
  if (b.readUInt32BE(0) === 0x000001ba) return true; // MPEG-PS
  return false;
}

/**
 * Throw away a local copy whose start is not video (a provider error page or
 * a file another writer zeroed) and fetch it again. Returns true when it did.
 */
export async function discardUnplayableVodSource(upstream: string): Promise<boolean> {
  if (!isVodSourceCacheEnabled()) return false;
  const entry = await ensureEntry(upstream);
  if (entry.bytes < 4096) return false;
  const filePath = entry.complete ? entry.finalPath : entry.partialPath;
  const fh = await fsp.open(filePath, "r").catch(() => null);
  if (!fh) return false;
  let head: Buffer;
  try {
    const buf = Buffer.alloc(512);
    const { bytesRead } = await fh.read(buf, 0, buf.length, 0);
    head = buf.subarray(0, bytesRead);
  } finally {
    await fh.close().catch(() => {});
  }
  if (sourceHeadLooksPlayable(head)) return false;
  console.warn(`[vod-source] discard unplayable source key=${entry.key.slice(0, 12)}`);
  await forceRedownloadVodSource(upstream);
  return true;
}

async function fileStartsWithErrorPage(filePath: string): Promise<boolean> {
  const fh = await fsp.open(filePath, "r").catch(() => null);
  if (!fh) return false;
  try {
    const head = Buffer.alloc(64);
    const { bytesRead } = await fh.read(head, 0, head.length, 0);
    return bytesLookLikeErrorPage(head.subarray(0, bytesRead));
  } catch {
    return false;
  } finally {
    await fh.close().catch(() => {});
  }
}

async function runDownload(entry: SourceEntry): Promise<void> {
  // Last line of defence: an entry that was dropped and recreated while its
  // download kept going must not start a second writer on the same file.
  if (writingPaths.has(entry.partialPath)) return;
  writingPaths.add(entry.partialPath);
  try {
    await runDownloadExclusive(entry);
  } finally {
    writingPaths.delete(entry.partialPath);
  }
}

async function runDownloadExclusive(entry: SourceEntry): Promise<void> {
  const referer = upstreamReferer(entry.upstream);
  await syncEntryBytes(entry);
  if (entry.complete) return;

  const existing = entry.bytes;
  const headers: Record<string, string> = {
    "user-agent": IPTV_UA_VOD,
  };
  if (referer) headers.Referer = referer;
  if (existing > 0) {
    headers.Range = `bytes=${existing}-`;
  }

  const ac = new AbortController();
  entry.abort = ac;

  let res: Response;
  try {
    res = await fetch(entry.upstream, {
      headers,
      redirect: "follow",
      cache: "no-store",
      signal: ac.signal,
    });
  } catch (err) {
    if (ac.signal.aborted) return;
    entry.error =
      err instanceof Error ? err.message : "Source download failed.";
    throw err;
  }

  if (res.status === 416 && existing > 0) {
    // Already have the full object according to the server.
    try {
      await fsp.rename(entry.partialPath, entry.finalPath);
      entry.complete = true;
      entry.sizeAuthoritative = true;
      await syncEntryBytes(entry);
      entry.error = undefined;
      return;
    } catch {
      /* fall through */
    }
  }

  if (!res.ok && res.status !== 206) {
    entry.error = `Provider returned HTTP ${res.status} while downloading.`;
    throw new Error(entry.error);
  }

  if (/^text\//i.test(res.headers.get("content-type") ?? "")) {
    await res.body?.cancel().catch(() => {});
    entry.error = PROVIDER_ERROR_PAGE;
    throw new Error(entry.error);
  }

  const totalFromRange = parseTotalFromContentRange(
    res.headers.get("content-range")
  );
  const contentLength = parseInt(res.headers.get("content-length") ?? "", 10);
  if (totalFromRange) {
    entry.totalBytes = totalFromRange;
    entry.sizeAuthoritative = true;
  } else if (
    res.status === 200 &&
    Number.isFinite(contentLength) &&
    contentLength > 0
  ) {
    entry.totalBytes = contentLength;
    entry.sizeAuthoritative = true;
  }

  const append = res.status === 206 && existing > 0;
  if (!append && existing > 0) {
    // Server ignored Range — restart from scratch.
    await fsp.rm(entry.partialPath, { force: true }).catch(() => {});
    entry.bytes = 0;
  }

  if (!res.body) {
    entry.error = "Provider returned an empty download body.";
    throw new Error(entry.error);
  }

  let written = append ? existing : 0;
  await reclaimVodSourceDisk();
  if (!append) {
    await fsp.rm(entry.partialPath, { force: true }).catch(() => {});
  }
  // Always O_APPEND: a positional writer whose file was truncated under it
  // leaves a zero-filled hole at the start that ffmpeg cannot open.
  const fh = await fsp.open(entry.partialPath, "a");
  try {
    const reader = res.body.getReader();
    while (true) {
      if (ac.signal.aborted) {
        try {
          await reader.cancel();
        } catch {
          /* noop */
        }
        return;
      }
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || value.byteLength === 0) continue;
      if (written === 0 && bytesLookLikeErrorPage(value)) {
        await reader.cancel().catch(() => {});
        entry.error = PROVIDER_ERROR_PAGE;
        throw new Error(entry.error);
      }
      await fh.write(value);
      written += value.byteLength;
      entry.bytes = written;
      entry.lastTouchAt = Date.now();
    }
  } catch (err) {
    if (ac.signal.aborted) return;
    if (isNoSpaceError(err)) {
      await reclaimDiskPressure();
    }
    entry.error =
      err instanceof Error ? err.message : "Source download interrupted.";
    throw err;
  } finally {
    await fh.close().catch(() => {});
    entry.abort = null;
  }

  await syncEntryBytes(entry);
  if (
    entry.totalBytes != null &&
    entry.bytes >= entry.totalBytes &&
    entry.bytes > 0
  ) {
    await fsp.rename(entry.partialPath, entry.finalPath);
    posixAdviseDontNeed(entry.finalPath);
    entry.complete = true;
    entry.error = undefined;
    await syncEntryBytes(entry);
    return;
  }

  if (entry.totalBytes != null && entry.bytes < entry.totalBytes) {
    // Truncated / connection drop — keep .partial so Range resume can continue.
    entry.error = undefined;
    return;
  }

  // No Content-Length / Content-Range: treat clean EOF as complete (common on some CDNs).
  if (entry.totalBytes == null && entry.bytes > 0) {
    await fsp.rename(entry.partialPath, entry.finalPath);
    entry.complete = true;
    entry.totalBytes = entry.bytes;
    entry.sizeAuthoritative = false;
    entry.error = undefined;
  }
}

/**
 * Throw away the on-disk episode and download it again.
 * A matching Content-Length can still be a truncated MKV: ffmpeg then stops
 * halfway and a seek into the rest never finds a picture.
 */
export async function forceRedownloadVodSource(upstream: string): Promise<void> {
  if (!isVodSourceCacheEnabled()) return;
  const entry = await ensureEntry(upstream);
  if (entry.abort) {
    try {
      entry.abort.abort();
    } catch {
      /* noop */
    }
    entry.abort = null;
  }
  const previous = entry.downloadPromise;
  entry.downloadPromise = null;
  // Let the cancelled download close its file before a new one opens it.
  await previous?.catch(() => {});
  await fsp.rm(entry.finalPath, { force: true }).catch(() => {});
  await fsp.rm(entry.partialPath, { force: true }).catch(() => {});
  entry.bytes = 0;
  entry.totalBytes = null;
  entry.complete = false;
  entry.sizeAuthoritative = false;
  entry.error = undefined;
  ensureVodSource(upstream);
}

/** Start (or resume) downloading the upstream file. Safe to call repeatedly. */
export function ensureVodSource(upstream: string): void {
  if (!isVodSourceCacheEnabled()) return;
  void ensureVodSourceStarted(upstream);
}

async function ensureVodSourceStarted(upstream: string): Promise<SourceEntry> {
  const entry = await ensureEntry(upstream);
  if (entry.complete) return entry;
  if (!entry.downloadPromise) {
    const run: Promise<void> = runDownload(entry)
      .catch(() => {
        /* error stored on entry */
      })
      .finally(() => {
        // A cancelled download finishing late must not clear its replacement,
        // or a third download starts next to it and both write the file.
        if (entry.downloadPromise === run) entry.downloadPromise = null;
      });
    entry.downloadPromise = run;
  }
  return entry;
}

export function touchVodSource(upstream: string): void {
  if (!isVodSourceCacheEnabled()) return;
  const key = vodSourceCacheKey(upstream);
  const entry = entries.get(key);
  if (entry) entry.lastTouchAt = Date.now();
  else ensureVodSource(upstream);
}

export async function getVodSourceStatus(
  upstream: string
): Promise<VodSourceStatus | null> {
  if (!isVodSourceCacheEnabled()) return null;
  const entry = await ensureEntry(upstream);
  return statusFromEntry(entry);
}

/**
 * Block until the local source has at least `minBytes` (or is complete / errored).
 */
export async function waitForVodSourceBytes(
  upstream: string,
  minBytes: number,
  opts?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<VodSourceStatus> {
  const timeoutMs = opts?.timeoutMs ?? 180_000;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (opts?.signal?.aborted) {
      throw new Error("Source download aborted.");
    }
    const entry = await ensureVodSourceStarted(upstream);
    entry.lastTouchAt = Date.now();
    if (entry.error && entry.bytes < minBytes && !entry.downloadPromise) {
      await ensureVodSourceStarted(upstream);
    }
    if (entry.complete || entry.bytes >= minBytes) {
      return statusFromEntry(entry);
    }
    if (entry.error && !entry.downloadPromise && entry.bytes === 0) {
      throw new Error(entry.error);
    }
    await new Promise((r) => setTimeout(r, 100));
  }

  const entry = await ensureEntry(upstream);
  if (entry.complete || entry.bytes >= minBytes) {
    return statusFromEntry(entry);
  }
  throw new Error(
    entry.error ||
      "Timed out waiting for enough of this episode to download for playback."
  );
}

/** Wait until enough of the file is local for an ffmpeg `-ss` seek to succeed. */
export async function waitForVodSourceForSeek(
  upstream: string,
  seekSec: number,
  opts?: {
    signal?: AbortSignal;
    timeoutMs?: number;
    durationSec?: number | null;
  }
): Promise<VodSourceStatus> {
  const st0 = await getVodSourceStatus(upstream);
  const need = estimateBytesForSeekSec(seekSec, {
    totalBytes: st0?.totalBytes,
    durationSec: opts?.durationSec,
  });
  const timeoutMs =
    opts?.timeoutMs ??
    Math.min(600_000, Math.max(180_000, Math.floor(seekSec) * 2_500 + 120_000));
  return waitForVodSourceBytes(upstream, need, {
    signal: opts?.signal,
    timeoutMs,
  });
}

/**
 * Abort an in-flight download but keep the partial/final file on disk.
 * Used when the player closes so single-connection panels free the slot.
 */
export function releaseVodSourceDownload(upstream: string): void {
  if (!isVodSourceCacheEnabled()) return;
  const key = vodSourceCacheKey(upstream);
  const entry = entries.get(key);
  if (!entry) return;
  entry.lastTouchAt = Date.now();
  if (entry.abort) {
    try {
      entry.abort.abort();
    } catch {
      /* noop */
    }
    entry.abort = null;
  }
}

/**
 * If a prior download was marked complete but the encode proves the file was
 * truncated (no authoritative Content-Length), reopen as partial so we can retry.
 */
export async function reopenVodSourceIfTruncated(
  upstream: string,
  encodedSec: number,
  durationSec: number | null
): Promise<boolean> {
  if (!isVodSourceCacheEnabled()) return false;
  if (durationSec == null || durationSec < 60) return false;
  // Old 85% gate blocked reopen for the entire last ~15% — exactly when a
  // truncated source + early ffmpeg EOF freezes the finale. Align with encode
  // completeness: only skip reopen once the tip is within the finale margin.
  if (encodedSec >= durationSec - 45) return false;

  const entry = await ensureEntry(upstream);
  if (!entry.complete) {
    ensureVodSource(upstream);
    return true;
  }
  if (entry.sizeAuthoritative) return false;

  try {
    if (
      await fsp
        .stat(entry.finalPath)
        .then(() => true)
        .catch(() => false)
    ) {
      await fsp.rename(entry.finalPath, entry.partialPath);
    }
  } catch {
    /* noop */
  }
  entry.complete = false;
  entry.totalBytes = null;
  entry.sizeAuthoritative = false;
  entry.error = undefined;
  await syncEntryBytes(entry);
  // Full re-fetch — tentative EOF left a short file; Range from end won't help.
  await fsp.rm(entry.partialPath, { force: true }).catch(() => {});
  entry.bytes = 0;
  ensureVodSource(upstream);
  return true;
}

/** True when the on-disk source is fully downloaded. */
export async function isVodSourceComplete(upstream: string): Promise<boolean> {
  if (!isVodSourceCacheEnabled()) return true; // no gate when disabled
  const entry = await ensureEntry(upstream);
  return entry.complete;
}

/**
 * Wait until the source grows past `afterBytes` (for ffmpeg EOF on a partial file).
 */
export async function waitForVodSourceGrowth(
  upstream: string,
  afterBytes: number,
  opts?: { signal?: AbortSignal; timeoutMs?: number }
): Promise<VodSourceStatus> {
  const timeoutMs = opts?.timeoutMs ?? 120_000;
  const deadline = Date.now() + timeoutMs;

  while (Date.now() < deadline) {
    if (opts?.signal?.aborted) {
      throw new Error("Source download aborted.");
    }
    const entry = await ensureVodSourceStarted(upstream);
    entry.lastTouchAt = Date.now();
    if (entry.complete || entry.bytes > afterBytes) {
      return statusFromEntry(entry);
    }
    await new Promise((r) => setTimeout(r, 200));
  }
  const entry = await ensureEntry(upstream);
  return statusFromEntry(entry);
}

export async function wipeVodSource(upstream: string): Promise<void> {
  const key = vodSourceCacheKey(upstream);
  const entry = entries.get(key);
  if (entry?.abort) {
    try {
      entry.abort.abort();
    } catch {
      /* noop */
    }
  }
  entries.delete(key);
  const root = sourceRoot();
  await fsp.rm(path.join(root, `${key}.partial`), { force: true }).catch(() => {});
  await fsp.rm(path.join(root, `${key}.bin`), { force: true }).catch(() => {});
}

function ensureIdleSweepRunning(): void {
  if (idleSweepTimer) return;
  idleSweepTimer = setInterval(() => {
    void sweepIdleVodSources();
  }, sourceIdleSweepMs());
  idleSweepTimer.unref?.();
}

async function sweepIdleVodSources(): Promise<void> {
  const now = Date.now();
  const idleMs = sourceIdleMs();
  for (const [key, entry] of [...entries.entries()]) {
    if (entry.downloadPromise) continue;
    if (now - entry.lastTouchAt < idleMs) continue;
    if (entry.abort) {
      try {
        entry.abort.abort();
      } catch {
        /* noop */
      }
    }
    entries.delete(key);
    await fsp.rm(entry.partialPath, { force: true }).catch(() => {});
    await fsp.rm(entry.finalPath, { force: true }).catch(() => {});
  }

  await reclaimVodSourceDisk();
}

async function mkdirSourceRoot(dir: string): Promise<void> {
  try {
    await fsp.mkdir(dir, { recursive: true });
  } catch (err) {
    if (!isNoSpaceError(err)) throw err;
    await reclaimDiskPressure();
    await fsp.mkdir(dir, { recursive: true });
  }
}

/**
 * Drop oldest source files until the cache is under its cap and the volume
 * has its free-space reserve. In-flight downloads are kept. The idle window
 * does not protect files once either limit is breached — that exemption is
 * what let the VPS hit ENOSPC while the configured cap was 15 GB.
 */
async function reclaimVodSourceDisk(): Promise<void> {
  const root = sourceRoot();
  let names: string[];
  try {
    names = await fsp.readdir(root);
  } catch {
    return;
  }

  const grouped = new Map<string, { bytes: number; mtimeMs: number }>();
  for (const name of names) {
    if (!name.endsWith(".bin") && !name.endsWith(".partial")) continue;
    const key = name.replace(/\.(bin|partial)$/, "");
    const p = path.join(root, name);
    try {
      const st = await fsp.stat(p);
      const prev = grouped.get(key);
      grouped.set(key, {
        bytes: (prev?.bytes ?? 0) + st.size,
        mtimeMs: Math.max(prev?.mtimeMs ?? 0, st.mtimeMs),
      });
    } catch {
      /* skip */
    }
  }

  const files = [...grouped.entries()].map(([key, info]) => ({
    key,
    bytes: info.bytes,
    mtimeMs: info.mtimeMs,
  }));
  const usedBytes = files.reduce((sum, f) => sum + f.bytes, 0);
  const protectKeys: string[] = [];
  for (const [key, entry] of entries) {
    if (entry.downloadPromise) protectKeys.push(key);
  }

  const victims = evictionKeysForPressure({
    files,
    usedBytes,
    maxBytes: vodSourceMaxCacheBytes(),
    freeBytes: await filesystemFreeBytes(root),
    reserveBytes: diskFreeReserveBytes(),
    protectKeys,
  });

  for (const key of victims) {
    const live = entries.get(key);
    if (live?.downloadPromise) continue;
    if (live?.abort) {
      try {
        live.abort.abort();
      } catch {
        /* noop */
      }
    }
    entries.delete(key);
    await fsp.rm(path.join(root, `${key}.partial`), { force: true }).catch(() => {});
    await fsp.rm(path.join(root, `${key}.bin`), { force: true }).catch(() => {});
  }
}

registerDiskReclaimer(reclaimVodSourceDisk);

/** Test helper — clear in-memory state. */
export function _resetVodSourceCacheForTests(): void {
  for (const entry of entries.values()) {
    try {
      entry.abort?.abort();
    } catch {
      /* noop */
    }
  }
  entries.clear();
  entryInflight.clear();
  writingPaths.clear();
  if (idleSweepTimer) {
    clearInterval(idleSweepTimer);
    idleSweepTimer = null;
  }
}
