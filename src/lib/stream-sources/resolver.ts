import type {
  AdminStreamSource,
  CatalogPlaybackRef,
  ResolvedPlaybackStream,
} from "@/lib/stream-sources/types";

export const DEFAULT_SOURCE_TIMEOUT_MS = 3_500;

type AddonStream = {
  url?: string;
  title?: string;
  name?: string;
  quality?: string;
  behaviorHints?: { bingeGroup?: string };
};

export type FetchFn = (
  url: string,
  init: RequestInit & { timeoutMs?: number }
) => Promise<Response>;

function streamIdForCatalog(ref: CatalogPlaybackRef): string {
  const imdb = ref.imdbId.trim();
  if (ref.kind === "movie") return imdb;
  const season = ref.season ?? 1;
  const episode = ref.episode ?? 1;
  return `${imdb}:${season}:${episode}`;
}

function qualityScoreFromHints(
  title?: string,
  quality?: string
): number {
  const blob = `${title || ""} ${quality || ""}`.toLowerCase();
  if (/\b2160|4k|uhd\b/.test(blob)) return 400;
  if (/\b1080|fhd\b/.test(blob)) return 300;
  if (/\b720\b/.test(blob)) return 200;
  if (/\b480|sd\b/.test(blob)) return 100;
  return 50;
}

function parseStreamsPayload(json: unknown): AddonStream[] {
  if (!json || typeof json !== "object") return [];
  const streams = (json as { streams?: unknown }).streams;
  if (!Array.isArray(streams)) return [];
  return streams.filter((s) => s && typeof s === "object") as AddonStream[];
}

function buildRequestUrl(source: AdminStreamSource, ref: CatalogPlaybackRef): string {
  const type = ref.kind === "movie" ? "movie" : "series";
  const id = streamIdForCatalog(ref);
  if (source.protocol === "json_template" && source.streamUrlTemplate) {
    return source.streamUrlTemplate
      .replaceAll("{type}", type)
      .replaceAll("{id}", encodeURIComponent(id))
      .replaceAll("{base}", source.baseUrl);
  }
  const base = source.baseUrl.replace(/\/+$/, "");
  return `${base}/stream/${type}/${encodeURIComponent(id)}.json`;
}

export async function fetchSourceStreams(
  source: AdminStreamSource,
  ref: CatalogPlaybackRef,
  fetchFn: FetchFn,
  timeoutMs = DEFAULT_SOURCE_TIMEOUT_MS
): Promise<ResolvedPlaybackStream[]> {
  const started = performance.now();
  const url = buildRequestUrl(source, ref);
  const res = await fetchFn(url, { timeoutMs });
  const latencyMs = Math.max(0, Math.round(performance.now() - started));
  if (!res.ok) return [];
  let json: unknown;
  try {
    json = await res.json();
  } catch {
    return [];
  }
  const rows = parseStreamsPayload(json);
  const out: ResolvedPlaybackStream[] = [];
  for (const row of rows) {
    const streamUrl = row.url?.trim();
    if (!streamUrl || !/^https?:\/\//i.test(streamUrl)) continue;
    const qualityScore = qualityScoreFromHints(
      row.title || row.name,
      row.quality
    );
    out.push({
      url: streamUrl,
      sourceId: source.id,
      sourceName: source.name,
      qualityScore,
      latencyMs,
    });
  }
  return out;
}

export function rankResolvedStreams(
  rows: ResolvedPlaybackStream[]
): ResolvedPlaybackStream[] {
  return [...rows].sort((a, b) => {
    const qualityDelta = b.qualityScore - a.qualityScore;
    if (qualityDelta !== 0) return qualityDelta;
    return a.latencyMs - b.latencyMs;
  });
}

export async function resolveCatalogStreamsParallel(
  sources: AdminStreamSource[],
  ref: CatalogPlaybackRef,
  fetchFn: FetchFn,
  timeoutMs = DEFAULT_SOURCE_TIMEOUT_MS
): Promise<ResolvedPlaybackStream[]> {
  const enabled = sources.filter((s) => s.enabled && s.baseUrl);
  if (!enabled.length) return [];
  const results = await Promise.all(
    enabled.map(async (source) => {
      try {
        return await fetchSourceStreams(source, ref, fetchFn, timeoutMs);
      } catch {
        return [] as ResolvedPlaybackStream[];
      }
    })
  );
  return rankResolvedStreams(results.flat());
}

export function defaultFetchWithTimeout(
  url: string,
  init: RequestInit & { timeoutMs?: number }
): Promise<Response> {
  const ms = init.timeoutMs ?? DEFAULT_SOURCE_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  const { timeoutMs: _drop, signal, ...rest } = init;
  return fetch(url, {
    ...rest,
    signal: signal ?? controller.signal,
  }).finally(() => clearTimeout(timer));
}