import {
  type IptvPlaylistCredentials,
  iptvPlaylistRequestHeaders,
  isPlainM3uPlaylistCredentials,
  isXtreamPlaylistCredentials,
} from "@/lib/iptv-provider-creds";
import type {
  AuthResponse,
  Category,
  LiveStream,
  SeriesEpisode,
  SeriesInfo,
  SeriesItem,
  ShortEPG,
  VodInfo,
  VodStream,
  XtreamCredentials,
} from "./xtream-types";
import { runEpgFetch } from "./epg-fetch-limiter";
import {
  isXtreamCatalogCacheAction,
  XTREAM_CATALOG_CACHE_MAX_AGE_SEC,
} from "./xtream-catalog-cache";
import {
  finalizeLiveCatalogAsync,
  MAX_LIVE_CATALOG_STREAMS,
  normalizeLiveStreamsPayload,
  normalizeLiveStreamsPayloadAsync,
} from "./xtream-live-catalog";
import { parsePositiveRouteId, normalizeServer } from "./utils";
import { yieldToMain } from "./yield-to-main";
import { resolveProviderMediaUrl } from "./image-proxy";
import { normalizeSeriesEpisodesMap } from "./series-episodes";

export { normalizeLiveStreamsPayload } from "./xtream-live-catalog";

export { buildImageProxy } from "./image-proxy";

/** Panels vary: listing array may sit under several keys or at the root. */
export function extractXtreamEpgPayload(raw: unknown): ShortEPG {
  if (raw == null || typeof raw !== "object") {
    return { epg_listings: [] };
  }
  if (Array.isArray(raw)) {
    return { epg_listings: raw as ShortEPG["epg_listings"] };
  }
  const r = raw as Record<string, unknown>;
  let list: unknown =
    r.epg_listings ??
    r.epgs ??
    r.epg ??
    r.listings ??
    r.programmes ??
    r.programmes_list;

  if (!Array.isArray(list) && r.data && typeof r.data === "object") {
    const d = r.data as Record<string, unknown>;
    list =
      d.epg_listings ??
      d.epgs ??
      d.listings ??
      list;
  }

  if (!Array.isArray(list) && list && typeof list === "object") {
    const inner = list as Record<string, unknown>;
    list =
      inner.epg_listings ??
      inner.listings ??
      inner.epgs ??
      inner.data;
  }

  if (!Array.isArray(list)) {
    return { epg_listings: [] };
  }
  return { epg_listings: list as ShortEPG["epg_listings"] };
}

/** Guess proxy mode from URL — PPV feeds sometimes ship direct MP4/MKV links. */
export function inferStreamProxyType(upstreamUrl: string): "hls" | "vod" {
  const path = upstreamUrl.split(/[?#]/)[0].toLowerCase();
  if (path.includes(".m3u8")) return "hls";
  if (/\.(mp4|mkv|avi|webm|mov)(\?|$)/i.test(path)) return "vod";
  return "hls";
}

/** Proxy a provider `direct_source` URL through `/api/stream`. */
export function buildDirectSourceProxyUrl(directSource: string): string {
  let ds = directSource.trim();
  if (ds.startsWith("//")) ds = `https:${ds}`;
  const params = new URLSearchParams({
    u: ds,
    type: inferStreamProxyType(ds),
  });
  return `/api/stream?${params.toString()}`;
}

/**
 * Live playback URL. Many event / PPV channels only work via `direct_source`
 * from the provider; the default …/live/…/id.m3u8 path is empty or invalid.
 */
export function buildLivePlayUrl(
  creds: IptvPlaylistCredentials,
  stream: Pick<LiveStream, "stream_id" | "direct_source">
): string {
  let ds = stream.direct_source?.trim();
  if (ds?.startsWith("//")) ds = `https:${ds}`;
  if (ds && /^https?:\/\//i.test(ds)) {
    return buildDirectSourceProxyUrl(ds);
  }
  if (isPlainM3uPlaylistCredentials(creds)) {
    return buildDirectSourceProxyUrl("");
  }
  return buildStreamUrl(creds, "live", stream.stream_id);
}

/**
 * Movie playback URL (sync). Uses `direct_source` when the panel provides one.
 * For MKV metadata, prefer `resolveMoviePlayUrl` to probe MP4 first.
 */
export function buildMoviePlayUrl(
  creds: XtreamCredentials,
  movie: Pick<VodStream, "stream_id" | "container_extension" | "direct_source">
): string {
  let ds = movie.direct_source?.trim();
  if (ds?.startsWith("//")) ds = `https:${ds}`;
  if (ds && /^https?:\/\//i.test(ds)) {
    return buildDirectSourceProxyUrl(ds);
  }
  const ext = movie.container_extension || "mp4";
  if (!isXtreamPlaylistCredentials(creds)) return buildDirectSourceProxyUrl("");
  return buildStreamUrl(creds, "movie", movie.stream_id, ext);
}

/**
 * Series episode playback URL. Some panels expose a direct MP4/HLS link per
 * episode (same idea as live `direct_source`).
 */
export function buildSeriesEpisodePlayUrl(
  creds: XtreamCredentials,
  episode: Pick<SeriesEpisode, "id" | "direct_source" | "container_extension">
): string {
  let ds = episode.direct_source?.trim();
  if (ds?.startsWith("//")) ds = `https:${ds}`;
  if (ds && /^https?:\/\//i.test(ds)) {
    return buildDirectSourceProxyUrl(ds);
  }
  const ext = episode.container_extension || "mkv";
  if (!isXtreamPlaylistCredentials(creds)) return buildDirectSourceProxyUrl("");
  return buildStreamUrl(creds, "series", parseInt(episode.id, 10), ext);
}

/**
 * Panels differ: some omit `info`, nest metadata at top level, or return episodic data only.
 * Normalizing avoids React crashes and useless "couldn't load" when episodes exist.
 */
function normalizeSeriesInfoResponse(raw: unknown, seriesId: number): SeriesInfo {
  if (raw === null || typeof raw !== "object") {
    throw new Error("Series API returned empty or invalid JSON.");
  }
  if (Array.isArray(raw)) {
    if (raw.length === 0) {
      return {
        seasons: [],
        info: { name: `Series ${seriesId}`, cover: "" },
        episodes: {},
      };
    }
    throw new Error(
      "Series API returned an unexpected list instead of series details."
    );
  }
  const r = raw as Record<string, unknown>;

  const ui = r.user_info;
  if (ui && typeof ui === "object") {
    const auth = (ui as Record<string, unknown>).auth;
    if (auth === 0 || auth === "0") {
      throw new Error(
        "Your provider rejected this request (session/auth). Sign out and sign in again."
      );
    }
  }

  let episodes: Record<string, SeriesEpisode[]> = {};
  const epRaw = r.episodes;
  if (epRaw && typeof epRaw === "object" && !Array.isArray(epRaw)) {
    const rawBySeason: Record<string, SeriesEpisode[]> = {};
    for (const [seasonKey, list] of Object.entries(epRaw)) {
      if (Array.isArray(list)) rawBySeason[seasonKey] = list as SeriesEpisode[];
    }
    episodes = normalizeSeriesEpisodesMap(rawBySeason, { seriesId }).episodes;
  }

  let info = r.info;
  if (!info || typeof info !== "object") {
    const name =
      typeof r.name === "string"
        ? r.name
        : typeof r.series_name === "string"
          ? r.series_name
          : typeof r.title === "string"
            ? r.title
            : `Series ${seriesId}`;
    const cover =
      typeof r.cover === "string"
        ? r.cover
        : typeof r.cover_big === "string"
          ? r.cover_big
          : typeof r.movie_image === "string"
            ? r.movie_image
            : "";
    info = {
      name,
      cover,
      plot: typeof r.plot === "string" ? r.plot : undefined,
      cast: typeof r.cast === "string" ? r.cast : undefined,
      director: typeof r.director === "string" ? r.director : undefined,
      genre: typeof r.genre === "string" ? r.genre : undefined,
      releaseDate:
        typeof r.releaseDate === "string"
          ? r.releaseDate
          : typeof r.release_date === "string"
            ? r.release_date
            : undefined,
      release_date:
        typeof r.release_date === "string"
          ? r.release_date
          : typeof r.releaseDate === "string"
            ? r.releaseDate
            : undefined,
      rating: typeof r.rating === "string" ? r.rating : undefined,
      backdrop_path: Array.isArray(r.backdrop_path)
        ? (r.backdrop_path as string[])
        : undefined,
      youtube_trailer:
        typeof r.youtube_trailer === "string" ? r.youtube_trailer : undefined,
      episode_run_time:
        typeof r.episode_run_time === "string" ? r.episode_run_time : undefined,
      category_id:
        typeof r.category_id === "string" ? r.category_id : undefined,
    };
  }

  const seasons = Array.isArray(r.seasons)
    ? (r.seasons as SeriesInfo["seasons"])
    : [];

  return {
    seasons,
    info: info as SeriesInfo["info"],
    episodes,
  };
}

/** Talks to our local `/api/xtream` proxy (CORS-safe, creds in headers). */
async function call<T>(
  creds: IptvPlaylistCredentials,
  params: Record<string, string | number | undefined>,
  signal?: AbortSignal,
  opts?: { turnstileToken?: string | null }
): Promise<T> {
  if (isPlainM3uPlaylistCredentials(creds)) {
    throw new Error("This action requires an Xtream server login.");
  }
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v === undefined || v === null || v === "") continue;
    qs.set(k, String(v));
  }
  const action =
    params.action !== undefined && params.action !== null && params.action !== ""
      ? String(params.action)
      : null;
  const headers: Record<string, string> = iptvPlaylistRequestHeaders(creds);
  const tok = opts?.turnstileToken?.trim();
  if (tok) headers["x-turnstile-token"] = tok;

  const res = await fetch(`/api/xtream?${qs.toString()}`, {
    method: "GET",
    headers,
    signal,
    cache: isXtreamCatalogCacheAction(action) ? "default" : "no-store",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let msg = `IPTV request failed (${res.status}).`;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (typeof j?.error === "string" && j.error.length > 0) {
        msg = j.error;
      }
    } catch {
      /* keep generic — avoids leaking raw upstream bodies into UI */
    }
    throw new Error(msg);
  }
  return (await res.json()) as T;
}

/** Some panels return `category_name` as a number — coerce before UI calls `.trim()`. */
export function normalizeCategoriesPayload(raw: unknown): Category[] {
  if (!Array.isArray(raw)) return [];
  const out: Category[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const o = item as Record<string, unknown>;
    const category_id =
      o.category_id != null ? String(o.category_id) : "";
    const category_name =
      typeof o.category_name === "string"
        ? o.category_name
        : String(o.category_name ?? "");
    if (!category_id && !category_name.trim()) continue;
    out.push({
      category_id,
      category_name,
      parent_id: Number(o.parent_id) || 0,
    });
  }
  return out;
}

export type LiveCatalogBundle = {
  categories: Category[];
  streams: LiveStream[];
  /** Precomputed on VPS — avoids scanning 10k+ streams in the browser for pickers. */
  countByCategoryId?: Record<string, number>;
  /** Precomputed on VPS — fast shelf grouping without re-walking the full catalog. */
  streamIdsByCategory?: Record<string, number[]>;
  /** Plain M3U: shared prefix stripped from {@link LiveStream.direct_source} in cache. */
  m3uStreamUrlPrefix?: string;
  /** Plain M3U: sole in-memory/disk stream representation ( {@link LiveStream} rows materialized per request). */
  m3uColumns?: import("@/lib/m3u-compact-catalog").M3uCatalogColumnsV1;
};

function liveCatalogServerDisabled(): boolean {
  const v = process.env.NEXT_PUBLIC_LIVE_CATALOG_SERVER?.trim();
  return v === "0" || v === "false";
}

function vodCatalogServerDisabled(): boolean {
  const v = process.env.NEXT_PUBLIC_VOD_CATALOG_SERVER?.trim();
  return v === "0" || v === "false";
}

function seriesCatalogServerDisabled(): boolean {
  const v = process.env.NEXT_PUBLIC_SERIES_CATALOG_SERVER?.trim();
  return v === "0" || v === "false";
}

/** VPS-built live catalogue (one request, normalized server-side). */
async function fetchLiveCatalogBundle(
  c: IptvPlaylistCredentials,
  signal?: AbortSignal
): Promise<LiveCatalogBundle> {
  const headers: Record<string, string> = iptvPlaylistRequestHeaders(c);
  if (isPlainM3uPlaylistCredentials(c)) {
    headers["x-live-catalog-slim"] = "1";
  }
  const res = await fetch("/api/live/catalog", {
    method: "GET",
    headers,
    signal,
    cache: "default",
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    let msg = `Live catalogue failed (${res.status}).`;
    try {
      const j = JSON.parse(text) as { error?: string };
      if (typeof j?.error === "string" && j.error.length > 0) msg = j.error;
    } catch {
      /* keep generic */
    }
    throw new Error(msg);
  }
  const text = await res.text();
  const { parseCatalogJson } = await import("@/lib/parse-catalog-json");
  return (await parseCatalogJson(text)) as LiveCatalogBundle;
}

async function fetchVodCatalogBundle(
  c: IptvPlaylistCredentials,
  signal?: AbortSignal
): Promise<import("@/lib/vod-catalog-bundle").VodCatalogBundle> {
  if (isPlainM3uPlaylistCredentials(c)) {
    const { bundleVodWithIndex } = await import("@/lib/vod-catalog-bundle");
    return bundleVodWithIndex([], []);
  }
  const headers: Record<string, string> = iptvPlaylistRequestHeaders(c);
  const res = await fetch("/api/vod/catalog", {
    method: "GET",
    headers,
    signal,
    cache: "default",
  });
  if (!res.ok) {
    throw new Error(`Movie catalog failed (${res.status}).`);
  }
  const text = await res.text();
  const { parseCatalogJson } = await import("@/lib/parse-catalog-json");
  return (await parseCatalogJson(text)) as import("@/lib/vod-catalog-bundle").VodCatalogBundle;
}

async function fetchSeriesCatalogBundle(
  c: IptvPlaylistCredentials,
  signal?: AbortSignal
): Promise<import("@/lib/vod-catalog-bundle").SeriesCatalogBundle> {
  if (isPlainM3uPlaylistCredentials(c)) {
    const { bundleSeriesWithIndex } = await import("@/lib/vod-catalog-bundle");
    return bundleSeriesWithIndex([], []);
  }
  const headers: Record<string, string> = iptvPlaylistRequestHeaders(c);
  const res = await fetch("/api/series/catalog", {
    method: "GET",
    headers,
    signal,
    cache: "default",
  });
  if (!res.ok) {
    throw new Error(`Series catalog failed (${res.status}).`);
  }
  const text = await res.text();
  const { parseCatalogJson } = await import("@/lib/parse-catalog-json");
  return (await parseCatalogJson(text)) as import("@/lib/vod-catalog-bundle").SeriesCatalogBundle;
}

const MAX_SERIES_CATALOG_ITEMS = 20_000;

/**
 * Many panels return an empty list for `get_series` without `category_id`.
 * If so, merge by fetching each series category (deduped by series_id).
 */
async function fetchSeriesStreamsCatalogMerged(
  c: XtreamCredentials,
  signal?: AbortSignal
): Promise<{ categories: Category[]; streams: SeriesItem[] }> {
  if (!seriesCatalogServerDisabled()) {
    try {
      const bundle = await fetchSeriesCatalogBundle(c, signal);
      return { categories: bundle.categories, streams: bundle.streams };
    } catch (e) {
      if (signal?.aborted) throw e;
      /* fall through to browser merge */
    }
  }

  const categories = normalizeCategoriesPayload(
    await call<unknown>(c, { action: "get_series_categories" }, signal)
  );
  if (!categories.length) {
    return { categories: [], streams: [] };
  }

  const rawAll = await call<unknown>(c, { action: "get_series" }, signal);
  const direct = Array.isArray(rawAll) ? (rawAll as SeriesItem[]) : [];
  const filteredDirect = direct.filter(
    (s) => parsePositiveRouteId(s.series_id) != null
  );
  if (filteredDirect.length > 0) {
    return {
      categories,
      streams: filteredDirect.slice(0, MAX_SERIES_CATALOG_ITEMS),
    };
  }

  const merged: SeriesItem[] = [];
  const seen = new Set<number>();
  const CATEGORY_FETCH_CONCURRENCY = 4;
  for (let i = 0; i < categories.length; i += CATEGORY_FETCH_CONCURRENCY) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    if (merged.length >= MAX_SERIES_CATALOG_ITEMS) break;

    const slice = categories.slice(i, i + CATEGORY_FETCH_CONCURRENCY);
    const settled = await Promise.allSettled(
      slice.map((cat) =>
        call<unknown>(
          c,
          { action: "get_series", category_id: cat.category_id },
          signal
        )
      )
    );

    for (const r of settled) {
      if (r.status !== "fulfilled") continue;
      const rows = Array.isArray(r.value) ? (r.value as SeriesItem[]) : [];
      for (const row of rows) {
        const id = parsePositiveRouteId(row.series_id);
        if (id == null || seen.has(id)) continue;
        seen.add(id);
        merged.push(row);
        if (merged.length >= MAX_SERIES_CATALOG_ITEMS) break;
      }
    }
    await yieldToMain();
  }

  return { categories, streams: merged };
}

/**
 * Many panels return an empty list for `get_live_streams` without `category_id`.
 * If so, merge streams by fetching each live category (deduped by stream_id).
 */
async function fetchLiveStreamsCatalogMerged(
  c: IptvPlaylistCredentials,
  opts?: { prefetchedCategories?: Category[]; signal?: AbortSignal }
): Promise<LiveStream[]> {
  const signal = opts?.signal;
  if (!liveCatalogServerDisabled()) {
    try {
      const bundle = await fetchLiveCatalogBundle(c, signal);
      return bundle.streams;
    } catch (e) {
      if (signal?.aborted) throw e;
      /* fall through to browser merge */
    }
  }
  const rawAll = await call<unknown>(
    c,
    { action: "get_live_streams" },
    signal
  );
  const server = isXtreamPlaylistCredentials(c) ? c.server : "";
  const direct = await normalizeLiveStreamsPayloadAsync(
    rawAll,
    server,
    signal
  );
  if (direct.length > 0) {
    return finalizeLiveCatalogAsync(direct, signal);
  }
  const categories =
    opts?.prefetchedCategories && opts.prefetchedCategories.length > 0
      ? opts.prefetchedCategories
      : normalizeCategoriesPayload(
          await call<unknown>(
            c,
            { action: "get_live_categories" },
            signal
          )
        );
  if (!categories.length) {
    return [];
  }
  const merged: LiveStream[] = [];
  const CATEGORY_FETCH_CONCURRENCY = 4;
  for (let i = 0; i < categories.length; i += CATEGORY_FETCH_CONCURRENCY) {
    if (signal?.aborted) {
      throw new DOMException("Aborted", "AbortError");
    }
    if (merged.length >= MAX_LIVE_CATALOG_STREAMS) break;

    const slice = categories.slice(i, i + CATEGORY_FETCH_CONCURRENCY);
    const settled = await Promise.allSettled(
      slice.map((cat) =>
        normalizeLiveStreamsPayloadAsync(
          call<unknown>(
            c,
            {
              action: "get_live_streams",
              category_id: cat.category_id,
            },
            signal
          ),
          server,
          signal
        )
      )
    );
    for (const r of settled) {
      if (r.status === "fulfilled") merged.push(...r.value);
    }
    await yieldToMain();
  }
  return finalizeLiveCatalogAsync(merged, signal);
}

export const xtream = {
  async authenticate(
    c: IptvPlaylistCredentials,
    opts?: { signal?: AbortSignal; turnstileToken?: string | null }
  ): Promise<AuthResponse> {
    if (isPlainM3uPlaylistCredentials(c)) {
      const res = await fetch("/api/m3u/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ creds: c }),
        signal: opts?.signal,
        cache: "no-store",
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        account?: AuthResponse;
      };
      if (!res.ok) {
        throw new Error(data.error || `M3U verify failed (${res.status}).`);
      }
      if (!data.account) {
        throw new Error("M3U verify returned no account.");
      }
      return data.account;
    }
    return call<AuthResponse>(c, {}, opts?.signal, {
      turnstileToken: opts?.turnstileToken,
    });
  },
  async liveCategories(c: IptvPlaylistCredentials, signal?: AbortSignal) {
    if (!liveCatalogServerDisabled()) {
      try {
        const bundle = await fetchLiveCatalogBundle(c, signal);
        return bundle.categories;
      } catch (e) {
        if (signal?.aborted) throw e;
      }
    }
    const raw = await call<unknown>(
      c,
      { action: "get_live_categories" },
      signal
    );
    return normalizeCategoriesPayload(raw);
  },
  /** Categories + merged streams from `/api/live/catalog` (cached on VPS). */
  async liveCatalogBundle(
    c: IptvPlaylistCredentials,
    signal?: AbortSignal
  ): Promise<LiveCatalogBundle> {
    if (!liveCatalogServerDisabled()) {
      return fetchLiveCatalogBundle(c, signal);
    }
    const categories = normalizeCategoriesPayload(
      await call<unknown>(c, { action: "get_live_categories" }, signal)
    );
    const streams = await fetchLiveStreamsCatalogMerged(c, {
      prefetchedCategories: categories,
      signal,
    });
    return { categories, streams };
  },
  /** React Query staleTime helper — matches server catalog TTL. */
  liveCatalogStaleMs: XTREAM_CATALOG_CACHE_MAX_AGE_SEC * 1000,
  async vodCategories(c: XtreamCredentials, signal?: AbortSignal) {
    const raw = await call<unknown>(
      c,
      { action: "get_vod_categories" },
      signal
    );
    return normalizeCategoriesPayload(raw);
  },
  async seriesCategories(c: XtreamCredentials, signal?: AbortSignal) {
    const raw = await call<unknown>(
      c,
      { action: "get_series_categories" },
      signal
    );
    return normalizeCategoriesPayload(raw);
  },
  async liveStreams(
    c: XtreamCredentials,
    categoryId?: string,
    signal?: AbortSignal
  ): Promise<LiveStream[]> {
    const raw = await call<unknown>(
      c,
      { action: "get_live_streams", category_id: categoryId },
      signal
    );
    if (!isXtreamPlaylistCredentials(c)) return [];
    return normalizeLiveStreamsPayload(raw, c.server);
  },
  /** Full live catalogue: fast path without category_id, then per-category merge if empty. */
  liveStreamsAll(
    c: XtreamCredentials,
    opts?: { prefetchedCategories?: Category[]; signal?: AbortSignal }
  ): Promise<LiveStream[]> {
    return fetchLiveStreamsCatalogMerged(c, opts);
  },
  vodStreams(c: XtreamCredentials, categoryId?: string, signal?: AbortSignal) {
    return call<VodStream[]>(
      c,
      { action: "get_vod_streams", category_id: categoryId },
      signal
    );
  },
  async vodCatalogBundle(c: XtreamCredentials, signal?: AbortSignal) {
    if (!vodCatalogServerDisabled()) {
      try {
        return await fetchVodCatalogBundle(c, signal);
      } catch (e) {
        if (signal?.aborted) throw e;
      }
    }
    const categories = normalizeCategoriesPayload(
      await call<unknown>(c, { action: "get_vod_categories" }, signal)
    );
    const streams = await call<VodStream[]>(
      c,
      { action: "get_vod_streams" },
      signal
    );
    const { bundleVodWithIndex } = await import("@/lib/vod-catalog-bundle");
    return bundleVodWithIndex(categories, streams ?? []);
  },
  series(c: XtreamCredentials, categoryId?: string, signal?: AbortSignal) {
    return call<SeriesItem[]>(
      c,
      { action: "get_series", category_id: categoryId },
      signal
    );
  },
  async seriesCatalogBundle(c: XtreamCredentials, signal?: AbortSignal) {
    const { categories, streams } = await fetchSeriesStreamsCatalogMerged(
      c,
      signal
    );
    const { bundleSeriesWithIndex } = await import("@/lib/vod-catalog-bundle");
    return bundleSeriesWithIndex(categories, streams);
  },
  vodInfo(c: XtreamCredentials, vodId: number, signal?: AbortSignal) {
    return call<VodInfo>(c, { action: "get_vod_info", vod_id: vodId }, signal);
  },
  async seriesInfo(c: XtreamCredentials, seriesId: number, signal?: AbortSignal) {
    const raw = await call<unknown>(
      c,
      { action: "get_series_info", series_id: seriesId },
      signal
    );
    return normalizeSeriesInfoResponse(raw, seriesId);
  },
  async shortEPG(
    c: XtreamCredentials,
    streamId: number,
    limit = 6,
    signal?: AbortSignal
  ) {
    return runEpgFetch(async () => {
      const raw = await call<unknown>(
        c,
        { action: "get_short_epg", stream_id: streamId, limit },
        signal
      );
      return extractXtreamEpgPayload(raw);
    });
  },
  /**
   * Full per-channel EPG (often multi-day). Many providers populate this
   * even when get_short_epg returns empty, so we use it both as a fallback
   * for the channel tile and as the source for the Guide view.
   */
  async simpleDataTable(
    c: XtreamCredentials,
    streamId: number,
    signal?: AbortSignal
  ) {
    return runEpgFetch(async () => {
      const raw = await call<unknown>(
        c,
        { action: "get_simple_data_table", stream_id: streamId },
        signal
      );
      return extractXtreamEpgPayload(raw);
    });
  },
};

/**
 * Build a stream URL that goes through our proxy. The proxy supports HLS
 * manifest rewriting (so segment URLs also flow through the proxy) and Range
 * requests for seekable VOD content.
 */
export function buildStreamUrl(
  creds: IptvPlaylistCredentials,
  kind: "live" | "movie" | "series",
  streamId: number,
  ext?: string
): string {
  const user = encodeURIComponent(creds.username);
  const pass = encodeURIComponent(creds.password);
  const path =
    kind === "live"
      ? `live/${user}/${pass}/${streamId}.m3u8`
      : `${kind}/${user}/${pass}/${streamId}.${ext || "mp4"}`;
  const upstream = `${normalizeServer(creds.server)}/${path}`;
  const params = new URLSearchParams({
    u: upstream,
    type: kind === "live" ? "hls" : "vod",
  });
  return `/api/stream?${params.toString()}`;
}

