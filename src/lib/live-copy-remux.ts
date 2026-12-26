import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, rm } from "node:fs/promises";
import path from "node:path";
import {
  decideLiveRemuxRestart,
  LIVE_REMUX_EXHAUSTED_RETRY_AFTER_SEC,
  recordLiveRemuxProcessExit,
  redactUrlForRemuxLog,
} from "./live-copy-remux-restart";

const IPTV_UA =
  "Mozilla/5.0 (Linux; Android 9; SM-G960F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 IPTVSmartersPlayer/3.1.5";

const SEGMENT_RE = /^seg_\d+\.ts$/;
const IDLE_MS = 45_000;
const PLAYLIST_WAIT_MS = 8_000;
/** First H.264 segment is slower than a copy. */
const BROWSER_PLAYLIST_WAIT_MS = 15_000;
const STDERR_TAIL_MAX = 4096;

export type LiveRemuxMode = "copy" | "browser";

export function isLiveCopyRemuxEnabled(): boolean {
  return process.env.STREAM_LIVE_REMUX !== "0";
}

function maxJobs(): number {
  const n = parseInt(process.env.STREAM_LIVE_REMUX_MAX_JOBS ?? "2", 10);
  return Number.isFinite(n) && n > 0 ? Math.min(n, 4) : 2;
}

function cacheRoot(): string {
  return (
    process.env.STREAM_LIVE_REMUX_DIR?.trim() ||
    path.join(process.cwd(), ".cache", "live-remux")
  );
}

export function liveRemuxJobHash(
  upstream: string,
  mode: LiveRemuxMode = "copy"
): string {
  return createHash("sha256")
    .update(`${mode}\n${upstream}`)
    .digest("hex")
    .slice(0, 24);
}

export function liveRemuxMediaBasename(name: string | null | undefined): string | null {
  if (!name) return null;
  const base = path.basename(name);
  return SEGMENT_RE.test(base) ? base : null;
}

export function buildLiveCopyRemuxArgs(opts: {
  inputUrl: string;
  outputDir: string;
  userAgent?: string;
}): string[] {
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-user_agent",
    opts.userAgent ?? IPTV_UA,
    "-reconnect",
    "1",
    "-reconnect_streamed",
    "1",
    "-reconnect_delay_max",
    "4",
    "-rw_timeout",
    "15000000",
    "-i",
    opts.inputUrl,
    "-c",
    "copy",
    "-f",
    "hls",
    "-hls_time",
    "4",
    "-hls_list_size",
    "6",
    "-hls_flags",
    "delete_segments+append_list+omit_endlist+independent_segments",
    "-hls_segment_filename",
    path.join(opts.outputDir, "seg_%05d.ts"),
    path.join(opts.outputDir, "index.m3u8"),
  ];
}

/**
 * One provider connection, re-encoded to H.264 Baseline + AAC-LC.
 * Phones and Safari can play this when the source is HEVC, MPEG-2, or Dolby/DTS.
 */
export function buildLiveBrowserTranscodeArgs(opts: {
  inputUrl: string;
  outputDir: string;
  userAgent?: string;
}): string[] {
  return [
    "-hide_banner",
    "-loglevel",
    "error",
    "-user_agent",
    opts.userAgent ?? IPTV_UA,
    "-reconnect",
    "1",
    "-reconnect_streamed",
    "1",
    "-reconnect_delay_max",
    "4",
    "-rw_timeout",
    "15000000",
    "-fflags",
    "+genpts+discardcorrupt",
    "-i",
    opts.inputUrl,
    "-map",
    "0:v:0",
    "-map",
    "0:a:0?",
    "-sn",
    "-dn",
    "-c:v",
    "libx264",
    "-preset",
    "ultrafast",
    "-tune",
    "zerolatency",
    "-profile:v",
    "baseline",
    "-level",
    "3.1",
    "-pix_fmt",
    "yuv420p",
    "-vf",
    "scale=w='min(1280,iw)':h=-2",
    "-b:v",
    "1400k",
    "-maxrate",
    "1800k",
    "-bufsize",
    "2800k",
    "-g",
    "48",
    "-keyint_min",
    "48",
    "-sc_threshold",
    "0",
    "-threads",
    "2",
    "-c:a",
    "aac",
    "-profile:a",
    "aac_low",
    "-ac",
    "2",
    "-ar",
    "48000",
    "-b:a",
    "128k",
    "-f",
    "hls",
    "-hls_time",
    "2",
    "-hls_list_size",
    "8",
    "-hls_flags",
    "delete_segments+append_list+omit_endlist+independent_segments",
    "-hls_segment_filename",
    path.join(opts.outputDir, "seg_%05d.ts"),
    path.join(opts.outputDir, "index.m3u8"),
  ];
}

/** Rewrite ffmpeg's relative segment names onto the same remux proxy URL. */
export function rewriteLiveRemuxPlaylist(
  playlist: string,
  segmentQueryPath: string
): string {
  return playlist
    .split("\n")
    .map((line) => {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) return line;
      const base = liveRemuxMediaBasename(trimmed.split("?")[0] ?? trimmed);
      if (!base) return line;
      const join = segmentQueryPath.includes("?") ? "&" : "?";
      return `${segmentQueryPath}${join}media=${encodeURIComponent(base)}`;
    })
    .join("\n");
}

type Job = {
  hash: string;
  dir: string;
  upstream: string;
  mode: LiveRemuxMode;
  proc: ChildProcess | null;
  lastAccessMs: number;
  ready: Promise<boolean>;
  procStartedAtMs: number;
  lastExitAtMs: number;
  lastExitCode: number | null;
  consecutiveQuickExits: number;
  restartTimestamps: number[];
  restartBlocked: "none" | "wait" | "exhausted";
  restartWaitMs: number;
  stderrTail: string;
  spawnInflight: Promise<void> | null;
};

const jobs = new Map<string, Job>();
let resolvedFfmpeg: string | null | undefined;

function ffmpegCandidates(): string[] {
  const out: string[] = [];
  const configured = process.env.STREAM_FFMPEG_PATH?.trim();
  if (configured) out.push(configured);
  out.push("/usr/bin/ffmpeg", "ffmpeg");
  return [...new Set(out)];
}

function probeFfmpeg(bin: string): Promise<boolean> {
  return new Promise((resolve) => {
    const child = spawn(bin, ["-version"], { stdio: "ignore" });
    child.on("error", () => resolve(false));
    child.on("close", (code) => resolve(code === 0));
  });
}

async function resolveFfmpeg(): Promise<string | null> {
  if (resolvedFfmpeg !== undefined) return resolvedFfmpeg;
  for (const candidate of ffmpegCandidates()) {
    if (await probeFfmpeg(candidate)) {
      resolvedFfmpeg = candidate;
      return candidate;
    }
  }
  resolvedFfmpeg = null;
  return null;
}

async function waitForPlaylist(dir: string, timeoutMs: number): Promise<boolean> {
  const file = path.join(dir, "index.m3u8");
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const text = await readFile(file, "utf8");
      if (text.includes("#EXTINF")) return true;
    } catch {
      /* not written yet */
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  return false;
}

function jobProcessAlive(job: Job): boolean {
  const p = job.proc;
  return p != null && p.exitCode == null && !p.killed;
}

function appendStderrTail(job: Job, chunk: Buffer): void {
  job.stderrTail = (job.stderrTail + chunk.toString("utf8")).slice(-STDERR_TAIL_MAX);
}

function logRemuxProcessExit(job: Job, code: number | null, signal: NodeJS.Signals | null): void {
  const host = redactUrlForRemuxLog(job.upstream);
  const detail = job.stderrTail.trim().replace(/\s+/g, " ").slice(0, 500);
  const suffix = detail ? ` stderr="${detail}"` : "";
  console.warn(
    `[live-remux] ffmpeg exited hash=${job.hash} mode=${job.mode} upstream=${host} code=${code ?? "null"} signal=${signal ?? "null"} quickExits=${job.consecutiveQuickExits}${suffix}`
  );
}

async function clearRemuxOutputDir(dir: string): Promise<void> {
  let names: string[] = [];
  try {
    names = await readdir(dir);
  } catch {
    return;
  }
  await Promise.all(
    names.map((name) => rm(path.join(dir, name), { recursive: true, force: true }))
  );
}

function wireFfmpegProcess(job: Job, proc: ChildProcess): void {
  job.proc = proc;
  job.procStartedAtMs = Date.now();
  job.stderrTail = "";
  proc.stderr?.on("data", (chunk: Buffer) => appendStderrTail(job, chunk));
  proc.on("error", () => {
    if (jobs.get(job.hash) === job) {
      void handleFfmpegExit(job, proc, null, null);
    }
  });
  proc.on("exit", (code, signal) => {
    void handleFfmpegExit(job, proc, code, signal);
  });
}

async function handleFfmpegExit(
  job: Job,
  proc: ChildProcess,
  code: number | null,
  signal: NodeJS.Signals | null
): Promise<void> {
  if (job.proc !== proc) return;
  job.proc = null;
  const exitAt = Date.now();
  job.lastExitAtMs = exitAt;
  job.lastExitCode = code;
  const updated = recordLiveRemuxProcessExit({
    procStartedAtMs: job.procStartedAtMs,
    exitAtMs: exitAt,
    consecutiveQuickExits: job.consecutiveQuickExits,
    restartTimestamps: job.restartTimestamps,
  });
  job.consecutiveQuickExits = updated.consecutiveQuickExits;
  job.restartTimestamps = updated.restartTimestamps;
  logRemuxProcessExit(job, code, signal);
  refreshRestartGate(job);
}

function refreshRestartGate(job: Job): void {
  const decision = decideLiveRemuxRestart({
    nowMs: Date.now(),
    lastExitAtMs: job.lastExitAtMs,
    consecutiveQuickExits: job.consecutiveQuickExits,
    restartTimestamps: job.restartTimestamps,
  });
  if (decision.action === "exhausted") {
    job.restartBlocked = "exhausted";
    job.restartWaitMs = LIVE_REMUX_EXHAUSTED_RETRY_AFTER_SEC * 1000;
    return;
  }
  if (decision.action === "wait") {
    job.restartBlocked = "wait";
    job.restartWaitMs = decision.backoffMs;
    return;
  }
  job.restartBlocked = "none";
  job.restartWaitMs = 0;
}

async function spawnFfmpegForJob(job: Job, ffmpeg: string): Promise<void> {
  await clearRemuxOutputDir(job.dir);
  const args =
    job.mode === "browser"
      ? buildLiveBrowserTranscodeArgs({ inputUrl: job.upstream, outputDir: job.dir })
      : buildLiveCopyRemuxArgs({ inputUrl: job.upstream, outputDir: job.dir });
  const proc = spawn(ffmpeg, args, { stdio: ["ignore", "ignore", "pipe"] });
  job.ready = waitForPlaylist(
    job.dir,
    job.mode === "browser" ? BROWSER_PLAYLIST_WAIT_MS : PLAYLIST_WAIT_MS
  );
  wireFfmpegProcess(job, proc);
  job.restartTimestamps.push(Date.now());
  refreshRestartGate(job);
}

function remuxProcessState(
  job: Job
): "running" | "wait" | "exhausted" | "needs-spawn" {
  refreshRestartGate(job);
  if (jobProcessAlive(job)) return "running";
  if (job.restartBlocked === "exhausted") return "exhausted";
  if (job.restartBlocked === "wait") return "wait";
  return "needs-spawn";
}

async function ensureJobProcessRunning(
  job: Job,
  ffmpeg: string
): Promise<"running" | "wait" | "exhausted"> {
  if (job.spawnInflight) {
    await job.spawnInflight;
    const after = remuxProcessState(job);
    return after === "needs-spawn" ? "wait" : after;
  }
  const initial = remuxProcessState(job);
  if (initial !== "needs-spawn") {
    return initial;
  }
  const inflight = (async () => {
    await spawnFfmpegForJob(job, ffmpeg);
  })();
  job.spawnInflight = inflight;
  try {
    await inflight;
  } finally {
    if (job.spawnInflight === inflight) job.spawnInflight = null;
  }
  const after = remuxProcessState(job);
  return after === "needs-spawn" ? "wait" : after;
}

function killJob(job: Job): void {
  try {
    job.proc?.kill("SIGKILL");
  } catch {
    /* already gone */
  }
  job.proc = null;
  jobs.delete(job.hash);
  void rm(job.dir, { recursive: true, force: true }).catch(() => {});
}

/** Stop ffmpeg remux jobs for this channel (copy + browser). Frees single-connection panels. */
export function releaseLiveRemuxJobsForUpstream(upstream: string): number {
  if (!/^https?:\/\//i.test(upstream.trim())) return 0;
  let released = 0;
  for (const mode of ["copy", "browser"] as const) {
    const hash = liveRemuxJobHash(upstream, mode);
    const job = jobs.get(hash);
    if (!job) continue;
    killJob(job);
    released += 1;
  }
  return released;
}

function sweepIdle(now: number): void {
  for (const job of jobs.values()) {
    if (now - job.lastAccessMs >= IDLE_MS) killJob(job);
  }
}

async function ensureJob(
  upstream: string,
  mode: LiveRemuxMode
): Promise<Job | "busy" | "no-ffmpeg" | "wait" | "exhausted"> {
  sweepIdle(Date.now());
  const hash = liveRemuxJobHash(upstream, mode);
  const ffmpeg = await resolveFfmpeg();
  if (!ffmpeg) return "no-ffmpeg";

  const existing = jobs.get(hash);
  if (existing) {
    existing.lastAccessMs = Date.now();
    const procState = await ensureJobProcessRunning(existing, ffmpeg);
    if (procState === "exhausted") return "exhausted";
    if (procState === "wait") return "wait";
    return existing;
  }
  if (jobs.size >= maxJobs()) return "busy";

  const dir = path.join(cacheRoot(), hash);
  await mkdir(dir, { recursive: true });
  const job: Job = {
    hash,
    dir,
    upstream,
    mode,
    proc: null,
    lastAccessMs: Date.now(),
    ready: Promise.resolve(false),
    procStartedAtMs: 0,
    lastExitAtMs: 0,
    lastExitCode: null,
    consecutiveQuickExits: 0,
    restartTimestamps: [],
    restartBlocked: "none",
    restartWaitMs: 0,
    stderrTail: "",
    spawnInflight: null,
  };
  jobs.set(hash, job);
  const procState = await ensureJobProcessRunning(job, ffmpeg);
  if (procState === "exhausted") return "exhausted";
  if (procState === "wait") return "wait";
  return job;
}

export type LiveRemuxResult = {
  status: number;
  body: string | Uint8Array | null;
  contentType: string;
  extraHeaders?: Record<string, string>;
};

function segmentQueryPath(requestUrl: string): string {
  const url = new URL(requestUrl);
  url.searchParams.delete("media");
  return `${url.pathname}${url.search}`;
}

function remuxUnavailable(
  message: string,
  retryAfterSec: number
): LiveRemuxResult {
  return {
    status: 503,
    body: message,
    contentType: "text/plain",
    extraHeaders: { "retry-after": String(retryAfterSec) },
  };
}

export async function handleLiveCopyRemux(opts: {
  requestUrl: string;
  upstream: string;
  media: string | null;
  head: boolean;
  mode?: LiveRemuxMode;
}): Promise<LiveRemuxResult> {
  if (!isLiveCopyRemuxEnabled()) {
    return {
      status: 503,
      body: "Live stabilize is turned off.",
      contentType: "text/plain",
    };
  }
  if (!/^https?:\/\//i.test(opts.upstream)) {
    return {
      status: 400,
      body: "Invalid upstream URL",
      contentType: "text/plain",
    };
  }

  const mediaName = liveRemuxMediaBasename(opts.media);
  if (opts.media && !mediaName) {
    return { status: 400, body: "Invalid segment", contentType: "text/plain" };
  }

  const mode = opts.mode === "browser" ? "browser" : "copy";
  let job: Job | "busy" | "no-ffmpeg" | "wait" | "exhausted";
  try {
    job = await ensureJob(opts.upstream, mode);
  } catch {
    return {
      status: 503,
      body: "Live stabilize is unavailable.",
      contentType: "text/plain",
    };
  }
  if (job === "busy") {
    return remuxUnavailable("Live stabilize is busy.", 3);
  }
  if (job === "no-ffmpeg") {
    return {
      status: 503,
      body: "Live stabilize is unavailable.",
      contentType: "text/plain",
    };
  }
  if (job === "exhausted") {
    return remuxUnavailable(
      "Live stabilize is recovering from upstream errors.",
      LIVE_REMUX_EXHAUSTED_RETRY_AFTER_SEC
    );
  }
  if (job === "wait") {
    const retrySec = Math.max(
      1,
      Math.ceil(
        (jobs.get(liveRemuxJobHash(opts.upstream, mode))?.restartWaitMs ?? 1000) /
          1000
      )
    );
    return remuxUnavailable("Live stabilize is restarting.", retrySec);
  }

  job.lastAccessMs = Date.now();
  const root = path.resolve(job.dir);

  if (mediaName) {
    const file = path.resolve(root, mediaName);
    if (!file.startsWith(root + path.sep)) {
      return { status: 400, body: "Invalid segment", contentType: "text/plain" };
    }
    try {
      const data = await readFile(file);
      return {
        status: 200,
        body: opts.head ? null : data,
        contentType: "video/mp2t",
      };
    } catch {
      return { status: 404, body: "Segment not ready", contentType: "text/plain" };
    }
  }

  if (!jobProcessAlive(job)) {
    refreshRestartGate(job);
    if (job.restartBlocked === "exhausted") {
      return remuxUnavailable(
        "Live stabilize is recovering from upstream errors.",
        LIVE_REMUX_EXHAUSTED_RETRY_AFTER_SEC
      );
    }
    const retrySec = Math.max(1, Math.ceil(job.restartWaitMs / 1000));
    return remuxUnavailable("Live stabilize is restarting.", retrySec);
  }

  const ready = await job.ready;
  const playlistPath = path.join(job.dir, "index.m3u8");
  let text = "";
  try {
    text = await readFile(playlistPath, "utf8");
  } catch {
    text = "";
  }
  if (!ready && !text.includes("#EXTINF")) {
    return remuxUnavailable("Live stabilize is not ready.", 2);
  }
  const rewritten = rewriteLiveRemuxPlaylist(text, segmentQueryPath(opts.requestUrl));
  return {
    status: 200,
    body: opts.head ? null : rewritten,
    contentType: "application/vnd.apple.mpegurl",
    extraHeaders: { "cache-control": "no-store" },
  };
}

/** @internal */
export function __resetLiveRemuxJobsForTests(): void {
  for (const job of [...jobs.values()]) killJob(job);
  resolvedFfmpeg = undefined;
}

/** @internal */
export function __getLiveRemuxJobForTests(
  upstream: string,
  mode: LiveRemuxMode = "copy"
): Job | undefined {
  return jobs.get(liveRemuxJobHash(upstream, mode));
}

export type { Job as LiveRemuxJobForTests };

export type LiveRemuxAdminJobSnapshot = {
  hash: string;
  mode: LiveRemuxMode;
  ffmpegRunning: boolean;
  ffmpegPid: number | null;
  idleMs: number;
  upstreamHint: string;
  restartBlocked: Job["restartBlocked"];
};

export type LiveRemuxAdminSnapshot = {
  enabled: boolean;
  maxJobs: number;
  activeJobs: number;
  jobs: LiveRemuxAdminJobSnapshot[];
};

function redactLiveUpstream(upstream: string): string {
  return redactUrlForRemuxLog(upstream);
}

export function getLiveRemuxAdminSnapshot(): LiveRemuxAdminSnapshot {
  const now = Date.now();
  let active = 0;
  const rows: LiveRemuxAdminJobSnapshot[] = [];
  const max = maxJobs();
  for (const job of jobs.values()) {
    const running = Boolean(job.proc && job.proc.exitCode == null);
    if (running) active += 1;
    rows.push({
      hash: job.hash,
      mode: job.mode,
      ffmpegRunning: running,
      ffmpegPid: job.proc?.pid ?? null,
      idleMs: now - job.lastAccessMs,
      upstreamHint: redactLiveUpstream(job.upstream),
      restartBlocked: job.restartBlocked,
    });
  }
  return { enabled: isLiveCopyRemuxEnabled(), maxJobs: max, activeJobs: active, jobs: rows };
}