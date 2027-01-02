import { auth } from "@/auth";
import { isStreamProxyAuthorized } from "@/lib/stream-proxy-access";
import {
  MAX_HLS_MANIFEST_REWRITE_CHARS,
  rewriteHlsManifest,
} from "@/lib/hls-manifest-rewrite";
import { coerceHttpResponseStatus } from "@/lib/http-response-status";
import { sanitizeTvMasterPlaylistIfNeeded } from "@/lib/hls-manifest-tv-sanitize";
import {
  getCachedManifest,
  liveHlsManifestCacheTtlMs,
  manifestCacheKey,
  setCachedManifest,
} from "@/lib/stream-manifest-cache";
import { validateUrlForSsrfProtection } from "@/lib/ssrf-protection";
import { clientIp } from "@/lib/client-ip";
import { recordIptvApiError } from "@/lib/iptv-api-error-metrics";
import { recordCastMetric } from "@/lib/cast-metrics";
import { isChromecastReceiverUserAgent } from "@/lib/chromecast-ua";
import { newRequestId, STREAM_PROXY_REQUEST_ID_HEADER } from "@/lib/request-id";
import { publicRequestOrigin } from "@/lib/public-request-origin";
import { tvBrowserNeedsMpegTs } from "@/lib/tv-user-agent";
import { passthroughStreamWithGracefulClose } from "@/lib/stream-proxy-passthrough";
import {
  acquireStreamProxySlot,
  recordStreamProxyBytes,
} from "@/lib/runtime-metrics";
import { maybeLogStreamUpstreamSlow } from "@/lib/stream-proxy-slow-log";
import {
  fetchWithHeadersTimeout,
  streamProxyHeadersTimeoutMs,
} from "@/lib/stream-upstream-headers-timeout";
import {
  hostRevokesStaleSegments,
  isRevokedTokenPayload,
  noteRevokedSegmentHost,
  trimLiveMediaPlaylistToEdge,
} from "@/lib/hls-revoked-edge";
import {
  isAllowedStreamProxyUserAgent,
  isStreamProxyUaCheckDisabled,
  streamProxyUaAllowExtraFromEnv,
} from "@/lib/stream-client-user-agent";
import { releaseLiveRemuxJobsForUpstream } from "@/lib/live-copy-remux";
import { limitStreamProxy } from "@/lib/stream-rate-limit";
import {
  handleVodTranscodeRequest,
  isVodTranscodeEnabledServer,
  releaseVodTranscodeJobs,
  abandonVodTranscodeWarm,
  upstreamEligibleForVodTranscode,
} from "@/lib/vod-transcode";
import {
  browserFriendlyVodSnippet,
  looksLikeHtmlContentType,
} from "@/lib/vod-stream-probe-server";
import { isBrowserDocumentNavigation } from "@/lib/stream-proxy-navigation";
import { handleLiveCopyRemux } from "@/lib/live-copy-remux";
import {
  clearUpstreamUnreachable,
  markUpstreamUnreachable,
  shouldMarkUpstreamUnreachableOnFetchError,
  shouldRetryUpstreamFetch,
  STREAM_UPSTREAM_STATE_HEADER,
  STREAM_UPSTREAM_UNREACHABLE,
  upstreamRecentlyUnreachable,
} from "@/lib/stream-upstream-unreachable";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Proxied manifests rewrite segment URIs to `/api/stream?u=…` (encoded upstream URL).
 * Upstream URLs may embed provider tokens or Xtream path segments — never log raw `u`
 * or forward opaque errors to clients in production (see fetchUpstream catch).
 *
 * Inbound clients must send a browser-class UA (`Mozilla/…`), a known
 * media-player UA (VLC, Infuse, …), Chromecast, or match
 * `STREAM_PROXY_UA_ALLOW_EXTRA`; see `stream-client-user-agent.ts`.
 *
 * Every response sets `x-request-id`; slow upstream completes log via `stream-proxy-slow-log.ts`.
 */
// Note: we deliberately do NOT forward the browser's `user-agent`. Most IPTV
// providers reject requests with browser UAs (especially on tokenized segment
// CDNs) returning 403. We always send an IPTV-friendly UA below.
const FORWARD_REQUEST_HEADERS = [
  "range",
  "accept",
  "accept-language",
  "if-range",
  // Do not forward If-None-Match / If-Modified-Since: upstream 304 cannot be
  // turned into a Fetch Response in the App Router (undici throws).
];

// Known-good UAs used by IPTV apps. Many providers allowlist these.
//   - HLS / live: most providers (and tokenized HLS CDNs) prefer the
//     Smarters/Android UA; some 403 anything else.
//   - VOD (movies/series): we use VLC. Some providers (ours included) return
//     200 OK with the *full* file when the Smarters UA sends a Range header,
//     instead of the correct 206 Partial Content. That breaks seeking and
//     blows up memory. VLC's UA gets the proper 206 from every provider
//     we've tested.
const IPTV_UA_HLS =
  "Mozilla/5.0 (Linux; Android 9; SM-G960F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36 IPTVSmartersPlayer/3.1.5";
const IPTV_UA_VOD = "VLC/3.0.20 LibVLC/3.0.20";

const FORWARD_RESPONSE_HEADERS = [
  "content-type",
  "content-length",
  "content-range",
  "accept-ranges",
  "cache-control",
  "etag",
  "last-modified",
];

async function fetchUpstream(
  urlStr: string,
  init: RequestInit
): Promise<Response> {
  let last: Response | undefined;
  let lastErr: unknown;
  const startedAt = Date.now();
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const res = await fetchWithHeadersTimeout(
        urlStr,
        init,
        streamProxyHeadersTimeoutMs()
      );
      last = res;
      const retry =
        res.status === 502 || res.status === 503 || res.status === 504;
      if (!retry || attempt === 2) return res;
    } catch (err) {
      // Provider TCP connects often die at ~10s (status null in the slow log).
      // One failure used to 502 the segment and the TV gave up.
      lastErr = err;
      if (attempt === 2 || !shouldRetryUpstreamFetch(Date.now() - startedAt)) {
        throw err;
      }
    }
    await new Promise((r) => setTimeout(r, 220 * (attempt + 1)));
  }
  if (last) return last;
  throw lastErr ?? new Error("upstream fetch failed");
}

function corsHeaders(extra: HeadersInit = {}, requestId?: string): Headers {
  const h = new Headers(extra);
  // Remove wildcard CORS - this endpoint is now auth-protected
  // Browsers with valid sessions will send credentials automatically
  h.set("Access-Control-Allow-Methods", "GET, HEAD, OPTIONS");
  h.set(
    "Access-Control-Allow-Headers",
    "Range, Origin, Accept, Accept-Language, Content-Type"
  );
  const baseExpose =
    "Content-Length, Content-Range, Accept-Ranges, X-Vod-Duration-Sec, X-Vod-Start-Offset-Sec, X-Vod-Encoded-Sec, X-Vod-Intro-Start, X-Vod-Intro-End, X-Vod-Intro-Kind, X-Vod-Credits-Start, X-Stream-Upstream";
  h.set(
    "Access-Control-Expose-Headers",
    requestId ? `${baseExpose}, ${STREAM_PROXY_REQUEST_ID_HEADER}` : baseExpose
  );
  if (requestId) {
    h.set(STREAM_PROXY_REQUEST_ID_HEADER, requestId);
  }
  return h;
}

function isManifest(contentType: string | null, urlPath: string) {
  if (urlPath.toLowerCase().endsWith(".m3u8")) return true;
  if (!contentType) return false;
  return /mpegurl|m3u|x-mpegurl/i.test(contentType);
}

function responseHostname(upstream: Response, fallback: string): string {
  try {
    return new URL(upstream.url).hostname || fallback;
  } catch {
    return fallback;
  }
}

function upstreamFetchMethod(head: boolean, streamType: string): string {
  if (head && (streamType === "hls" || streamType === "mpegts")) return "GET";
  return head ? "HEAD" : "GET";
}

async function discardUpstreamBodyForHead(
  upstream: Response,
  head: boolean
): Promise<void> {
  if (!head || !upstream.body) return;
  try {
    await upstream.body.cancel();
  } catch {
    /* ignore */
  }
}

/**
 * Token CDNs reject every segment except the live edge with a tiny JSON body.
 * Remember the host so the next media playlist can drop the dead window.
 */
async function rememberRevokedSegmentHost(
  upstream: Response,
  fallbackHost: string
): Promise<void> {
  const contentType = upstream.headers.get("content-type") ?? "";
  if (!/json/i.test(contentType)) return;
  try {
    const body = await upstream.clone().text();
    if (!isRevokedTokenPayload(body)) return;
    noteRevokedSegmentHost(responseHostname(upstream, fallbackHost));
  } catch {
    /* Body already consumed — skip the mark rather than failing playback. */
  }
}

export async function OPTIONS() {
  return new Response(null, { status: 204, headers: corsHeaders() });
}

export async function HEAD(req: NextRequest) {
  return handle(req, /*head*/ true);
}

export async function GET(req: NextRequest) {
  return handle(req, /*head*/ false);
}

export async function POST(req: NextRequest) {
  return handle(req, /*head*/ false);
}

async function handle(req: NextRequest, head: boolean) {
  const requestId = newRequestId();
  const ua = req.headers.get("user-agent") ?? "";

  // Require authentication to prevent use as an open proxy
  const session = await auth();
  if (!isStreamProxyAuthorized(req, session)) {
    return new Response("Unauthorized", {
      status: 401,
      headers: corsHeaders({ "content-type": "text/plain" }, requestId),
    });
  }

  const rl = limitStreamProxy(clientIp(req));
  if (!rl.ok) {
    recordIptvApiError("stream_rate_limited");
    return new Response("Too many requests", {
      status: 429,
      headers: corsHeaders(
        {
          "content-type": "text/plain",
          "retry-after": String(rl.retryAfterSec),
        },
        requestId
      ),
    });
  }

  if (!isStreamProxyUaCheckDisabled()) {
    const extras = streamProxyUaAllowExtraFromEnv();
    if (!isAllowedStreamProxyUserAgent(ua, extras)) {
      if (new URL(req.url).searchParams.get("cast") === "1") {
        recordCastMetric("cast_stream_forbidden_ua");
      }
      return new Response("Forbidden", {
        status: 403,
        headers: corsHeaders({ "content-type": "text/plain" }, requestId),
      });
    }
  }

  const url = new URL(req.url);
  const target = url.searchParams.get("u");
  const type = url.searchParams.get("type") || "vod";
  const forCast = url.searchParams.get("cast") === "1";
  /**
   * Strip HEVC/Dolby ladder rungs when a safer variant exists (all HLS clients).
   * Chromecast uses native HLS — never propagate browser `compat=mse` on cast URLs.
   */
  const compatMse =
    !forCast &&
    (type === "hls" || url.searchParams.get("compat") === "mse");

  if (!target) {
    return new Response("Missing 'u' parameter", {
      status: 400,
      headers: corsHeaders({ "content-type": "text/plain" }, requestId),
    });
  }

  /**
   * Address-bar / new-tab opens used to dump the raw m3u8 (Chrome won't play it).
   * Send humans to `/play`, which uses hls.js. VLC / Cast / XHR stay on this route.
   */
  if (
    !head &&
    req.method === "GET" &&
    url.searchParams.get("probe") !== "1" &&
    url.searchParams.get("transcode") !== "release" &&
    url.searchParams.get("remux") !== "release" &&
    isBrowserDocumentNavigation(req.headers)
  ) {
    // Relative Location — req.url is http://127.0.0.1:3000 behind Caddy.
    return new Response(null, {
      status: 302,
      headers: { Location: `/play${url.search}` },
    });
  }

  const releaseStreamSlot = acquireStreamProxySlot();
  const finishStreamSlot = () => releaseStreamSlot();
  req.signal.addEventListener("abort", finishStreamSlot, { once: true });

  const respondShort = (res: Response) => {
    queueMicrotask(finishStreamSlot);
    return res;
  };

  const transcodeMode = url.searchParams.get("transcode");
  if (transcodeMode === "release") {
    if (!isVodTranscodeEnabledServer()) {
      return respondShort(
        new Response("VOD transcode is not enabled.", {
          status: 503,
          headers: corsHeaders({ "content-type": "text/plain" }, requestId),
        })
      );
    }
    if (!upstreamEligibleForVodTranscode(target)) {
      return respondShort(
        new Response("URL is not eligible for VOD transcode.", {
          status: 400,
          headers: corsHeaders({ "content-type": "text/plain" }, requestId),
        })
      );
    }
    releaseVodTranscodeJobs(target);
    return respondShort(
      new Response(null, {
        status: 204,
        headers: corsHeaders(undefined, requestId),
      })
    );
  }
  if (transcodeMode === "release-warm") {
    if (!isVodTranscodeEnabledServer()) {
      return respondShort(
        new Response("VOD transcode is not enabled.", {
          status: 503,
          headers: corsHeaders({ "content-type": "text/plain" }, requestId),
        })
      );
    }
    if (!upstreamEligibleForVodTranscode(target)) {
      return respondShort(
        new Response("URL is not eligible for VOD transcode.", {
          status: 400,
          headers: corsHeaders({ "content-type": "text/plain" }, requestId),
        })
      );
    }
    abandonVodTranscodeWarm(target);
    return respondShort(
      new Response(null, {
        status: 204,
        headers: corsHeaders(undefined, requestId),
      })
    );
  }
  if (transcodeMode === "hls") {
    if (!isVodTranscodeEnabledServer()) {
      return respondShort(
        new Response("VOD transcode is not enabled.", {
          status: 503,
          headers: corsHeaders({ "content-type": "text/plain" }, requestId),
        })
      );
    }
    const media = url.searchParams.get("media");
    const tcResetToken = url.searchParams.get("tc_reset")?.trim() ?? "";
    const tcReset = tcResetToken.length > 0;
    const tcSeekRaw = parseFloat(url.searchParams.get("tc_seek") ?? "0");
    const tcSeek =
      Number.isFinite(tcSeekRaw) && tcSeekRaw > 0
        ? Math.floor(tcSeekRaw)
        : 0;
    const forCast = url.searchParams.get("cast") === "1";
    const tcStartedAt = Date.now();
    const tc = await handleVodTranscodeRequest({
      upstream: target,
      media,
      head,
      signal: req.signal,
      compatMse,
      resetCache: tcReset,
      resetToken: tcReset ? tcResetToken : undefined,
      seekSec: tcSeek,
      forCast,
      proxyOrigin: forCast ? publicRequestOrigin(req) : undefined,
      mpegts: tvBrowserNeedsMpegTs(ua),
    });
    const tcHeaders = corsHeaders(
      {
        "content-type": tc.contentType ?? "text/plain",
        ...(tc.extraHeaders ?? {}),
      },
      requestId
    );
    const tcStatus = coerceHttpResponseStatus(tc.status);
    if (!head) {
      const bodyBytes =
        tc.body instanceof Uint8Array ? tc.body.byteLength : undefined;
      console.info(
        `[vod-req] ${media ?? "playlist"} status=${tcStatus} ms=${Date.now() - tcStartedAt}` +
          (bodyBytes != null ? ` bytes=${bodyBytes}` : "") +
          (tcSeek ? ` seek=${tcSeek}` : "") +
          (tcReset ? " reset" : "") +
          (req.signal.aborted ? " client-gone" : "") +
          (tc.errorText ? ` err=${JSON.stringify(tc.errorText.slice(0, 120))}` : "")
      );
    }
    if (tc.errorText) {
      if (
        tcStatus === 503 &&
        /busy|too many/i.test(tc.errorText)
      ) {
        recordIptvApiError("vod_transcode_busy");
      }
      return respondShort(
        new Response(tc.errorText, { status: tcStatus, headers: tcHeaders })
      );
    }
    if (tc.body instanceof ReadableStream) {
      const tracked = trackStreamBodyBytes(
        passthroughStreamWithGracefulClose(tc.body, req.signal),
        finishStreamSlot
      );
      return new Response(tracked, { status: tcStatus, headers: tcHeaders });
    }
    return respondShort(
      new Response(tc.body ?? null, { status: tcStatus, headers: tcHeaders })
    );
  }

  let upstreamUrl: URL;
  try {
    upstreamUrl = new URL(target);
  } catch {
    return respondShort(
      new Response("Invalid upstream URL", {
        status: 400,
        headers: corsHeaders({ "content-type": "text/plain" }, requestId),
      })
    );
  }

  // SSRF protection: prevent access to localhost and cloud metadata
  try {
    validateUrlForSsrfProtection(upstreamUrl, "stream");
  } catch {
    return respondShort(
      new Response("Forbidden destination", {
        status: 403,
        headers: corsHeaders({ "content-type": "text/plain" }, requestId),
      })
    );
  }

  const liveRemuxMode = url.searchParams.get("remux");
  if (liveRemuxMode === "release") {
    releaseLiveRemuxJobsForUpstream(target);
    return respondShort(
      new Response(null, {
        status: 204,
        headers: corsHeaders(undefined, requestId),
      })
    );
  }
  if (
    (liveRemuxMode === "copy" || liveRemuxMode === "browser") &&
    type === "hls"
  ) {
    const remux = await handleLiveCopyRemux({
      requestUrl: req.url,
      upstream: target,
      media: url.searchParams.get("media"),
      head,
      mode: liveRemuxMode,
    });
    const remuxBody =
      remux.body == null || typeof remux.body === "string"
        ? remux.body
        : new Blob([new Uint8Array(remux.body)]);
    return respondShort(
      new Response(remuxBody, {
        status: coerceHttpResponseStatus(remux.status),
        headers: corsHeaders(
          {
            "content-type": remux.contentType,
            ...(remux.extraHeaders ?? {}),
          },
          requestId
        ),
      })
    );
  }

  if (
    url.searchParams.get("probe") === "1" &&
    type === "vod" &&
    !transcodeMode
  ) {
    const probeHeaders = new Headers();
    probeHeaders.set("user-agent", IPTV_UA_VOD);
    probeHeaders.set("range", "bytes=0-15");
    probeHeaders.set(
      "referer",
      `${upstreamUrl.protocol}//${upstreamUrl.host}/`
    );
    probeHeaders.set("origin", `${upstreamUrl.protocol}//${upstreamUrl.host}`);
    probeHeaders.set("connection", "close");

    try {
      const upstream = await fetchUpstream(upstreamUrl.toString(), {
        method: "GET",
        headers: probeHeaders,
        redirect: "follow",
        cache: "no-store",
        signal: req.signal,
      });
      const status = upstream.status;
      if (status === 404 || status === 410 || status === 403) {
        await upstream.body?.cancel().catch(() => {});
        return respondShort(
          new Response(null, { status, headers: corsHeaders({}, requestId) })
        );
      }
      if (
        status === 551 ||
        status === 503 ||
        status === 429 ||
        status === 502
      ) {
        await upstream.body?.cancel().catch(() => {});
        return respondShort(
          new Response(null, {
            status: 409,
            headers: corsHeaders({ "x-vod-probe": "busy" }, requestId),
          })
        );
      }
      if (!upstream.ok && status !== 206) {
        await upstream.body?.cancel().catch(() => {});
        return respondShort(
          new Response(null, {
            status: 404,
            headers: corsHeaders({}, requestId),
          })
        );
      }
      const ct = upstream.headers.get("content-type") ?? "";
      if (looksLikeHtmlContentType(ct)) {
        await upstream.body?.cancel().catch(() => {});
        return respondShort(
          new Response(null, {
            status: 404,
            headers: corsHeaders({}, requestId),
          })
        );
      }
      const buf = new Uint8Array(await upstream.arrayBuffer());
      const playable = browserFriendlyVodSnippet(buf);
      return respondShort(
        new Response(null, {
          status: playable ? 204 : 404,
          headers: corsHeaders({}, requestId),
        })
      );
    } catch {
      return respondShort(
        new Response(null, {
          status: 502,
          headers: corsHeaders({}, requestId),
        })
      );
    }
  }

  // Must run before the upstream fetch. A cache hit that still GETs the CDN
  // rotates one-time segment tokens and the player then 403s with "revoked".
  if (type === "hls" && !head) {
    const cacheKey = manifestCacheKey({
      upstream: target,
      compatMse,
      forCast,
    });
    const cached = getCachedManifest(cacheKey);
    if (cached != null && liveHlsManifestCacheTtlMs(cached) != null) {
      let playlistHost = "";
      try {
        playlistHost = new URL(target).hostname;
      } catch {
        playlistHost = "";
      }
      const body = hostRevokesStaleSegments(playlistHost)
        ? trimLiveMediaPlaylistToEdge(cached)
        : cached;
      const hitHeaders = corsHeaders({}, requestId);
      hitHeaders.set("content-type", "application/vnd.apple.mpegurl");
      hitHeaders.set("x-stream-manifest-cache", "hit");
      recordStreamProxyBytes(body.length);
      return respondShort(
        new Response(body, {
          status: 200,
          headers: hitHeaders,
        })
      );
    }
  }

  const fwdHeaders = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const v = req.headers.get(name);
    if (v) fwdHeaders.set(name, v);
  }
  // Pick the UA most likely to keep this provider happy for this kind of
  // request (see comment near IPTV_UA_HLS / IPTV_UA_VOD).
  // Live cast must use HLS/Smarters UA even if a stale manifest still has
  // type=vod on segments — VLC UA often 403s live CDNs on Chromecast.
  // type=mpegts is a phone live MPEG-TS passthrough (same providers as HLS).
  const useHlsUa =
    type === "hls" ||
    type === "mpegts" ||
    (forCast && url.searchParams.get("transcode") !== "hls");
  fwdHeaders.set("user-agent", useHlsUa ? IPTV_UA_HLS : IPTV_UA_VOD);
  // Some providers also check Referer / Origin. Spoof it as the upstream.
  fwdHeaders.set(
    "referer",
    `${upstreamUrl.protocol}//${upstreamUrl.host}/`
  );
  fwdHeaders.set("origin", `${upstreamUrl.protocol}//${upstreamUrl.host}`);

  const viewer = req.headers.get("cf-connecting-ip")?.trim() || clientIp(req);
  if (!head && upstreamRecentlyUnreachable(upstreamUrl.hostname, viewer)) {
    return respondShort(
      new Response("Upstream fetch failed.", {
        status: 502,
        headers: corsHeaders(
          {
            "content-type": "text/plain",
            [STREAM_UPSTREAM_STATE_HEADER]: STREAM_UPSTREAM_UNREACHABLE,
          },
          requestId
        ),
      })
    );
  }

  let upstream: Response;
  const upstreamT0 = Date.now();
  try {
    upstream = await fetchUpstream(upstreamUrl.toString(), {
      method: upstreamFetchMethod(head, type),
      headers: fwdHeaders,
      redirect: "follow",
      cache: "no-store",
      signal: req.signal,
    });
  } catch (err) {
    const durationMs = Date.now() - upstreamT0;
    maybeLogStreamUpstreamSlow({
      requestId,
      durationMs,
      streamType: type,
      upstreamHost: upstreamUrl.hostname,
      upstreamStatus: null,
    });
    const markUnreachable = shouldMarkUpstreamUnreachableOnFetchError({
      isHead: head,
      signalAborted: req.signal.aborted,
    });
    if (markUnreachable) {
      markUpstreamUnreachable(upstreamUrl.hostname, viewer);
    }
    /** Never forward raw Error.message in production — may contain URLs or upstream hints. */
    const detail =
      process.env.NODE_ENV !== "production" && err instanceof Error
        ? err.message
        : null;
    const body =
      detail != null ? `Upstream fetch failed: ${detail}` : "Upstream fetch failed.";
    return respondShort(
      new Response(body, {
        status: 502,
        headers: corsHeaders(
          {
            "content-type": "text/plain",
            ...(markUnreachable
              ? { [STREAM_UPSTREAM_STATE_HEADER]: STREAM_UPSTREAM_UNREACHABLE }
              : {}),
          },
          requestId
        ),
      })
    );
  }
  clearUpstreamUnreachable(upstreamUrl.hostname, viewer);

  maybeLogStreamUpstreamSlow({
    requestId,
    durationMs: Date.now() - upstreamT0,
    streamType: type,
    upstreamHost: upstreamUrl.hostname,
    upstreamStatus: upstream.status,
  });

  if (upstream.status >= 400 && upstream.status < 500) {
    recordIptvApiError("stream_upstream_4xx");
    if (upstream.status === 403 && !head) {
      await rememberRevokedSegmentHost(upstream, upstreamUrl.hostname);
    }
    if (forCast || isChromecastReceiverUserAgent(ua)) {
      recordCastMetric("cast_stream_4xx");
    }
  } else if (upstream.status >= 500) {
    recordIptvApiError("stream_upstream_5xx");
    if (forCast || isChromecastReceiverUserAgent(ua)) {
      recordCastMetric("cast_stream_5xx");
    }
  }
  const upstreamResponseStatus = coerceHttpResponseStatus(upstream.status);

  const contentType = upstream.headers.get("content-type");
  const responseHeaders = corsHeaders({}, requestId);
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const v = upstream.headers.get(name);
    if (v) responseHeaders.set(name, v);
  }
  const contentLength = upstream.headers.get("content-length");
  if (contentLength) {
    recordStreamProxyBytes(parseInt(contentLength, 10));
  }

  // For HLS we may need to rewrite the manifest. CRITICAL: use the FINAL
  // URL after any redirects (`upstream.url`) as the base for resolving
  // relative segment URIs. Many IPTV providers 302 the m3u8 to a different
  // origin/CDN — segments are relative to *that* origin, not the original.
  if (
    type === "hls" &&
    (isManifest(contentType, upstreamUrl.pathname) ||
      isManifest(contentType, new URL(upstream.url).pathname))
  ) {
    if (head) {
      await discardUpstreamBodyForHead(upstream, head);
      return respondShort(
        new Response(null, {
          status: upstreamResponseStatus,
          headers: responseHeaders,
        })
      );
    }

    const forCastManifest = url.searchParams.get("cast") === "1";
    const cacheKey = manifestCacheKey({
      upstream: target,
      compatMse,
      forCast: forCastManifest,
    });
    let playlistHost = upstreamUrl.hostname;
    try {
      playlistHost = new URL(target).hostname || playlistHost;
    } catch {
      /* Relative or malformed `u` — trim only applies to absolute CDN hosts. */
    }
    const dropRevokedWindow = hostRevokesStaleSegments(playlistHost);

    const declaredLen = parseInt(contentLength ?? "", 10);
    if (
      Number.isFinite(declaredLen) &&
      declaredLen > MAX_HLS_MANIFEST_REWRITE_CHARS
    ) {
      if (head || !upstream.body) {
        await discardUpstreamBodyForHead(upstream, head);
        return respondShort(
          new Response(null, {
            status: upstreamResponseStatus,
            headers: responseHeaders,
          })
        );
      }
      const body = passthroughStreamWithGracefulClose(upstream.body, req.signal);
      const tracked = trackStreamBodyBytes(body, finishStreamSlot);
      return new Response(tracked, {
        status: upstreamResponseStatus,
        headers: responseHeaders,
      });
    }

    let text = await upstream.text();
    let finalManifestUrl: URL;
    try {
      finalManifestUrl = new URL(upstream.url);
    } catch {
      finalManifestUrl = upstreamUrl;
    }
    if (compatMse || forCastManifest) {
      text = sanitizeTvMasterPlaylistIfNeeded(text);
    }
    if (
      dropRevokedWindow ||
      hostRevokesStaleSegments(finalManifestUrl.hostname)
    ) {
      text = trimLiveMediaPlaylistToEdge(text);
    }
    const rewritten = rewriteHlsManifest(text, finalManifestUrl, {
      compatMse,
      forCast: forCastManifest,
      proxyOrigin: forCastManifest ? publicRequestOrigin(req) : undefined,
    });
    const manifestTtl = liveHlsManifestCacheTtlMs(rewritten);
    if (manifestTtl != null) {
      setCachedManifest(cacheKey, rewritten, manifestTtl);
    }
    responseHeaders.set("content-type", "application/vnd.apple.mpegurl");
    responseHeaders.set("x-stream-manifest-cache", "miss");
    responseHeaders.delete("content-length");
    recordStreamProxyBytes(rewritten.length);
    return respondShort(
      new Response(rewritten, {
        status: upstreamResponseStatus,
        headers: responseHeaders,
      })
    );
  }

  if (head || !upstream.body) {
    await discardUpstreamBodyForHead(upstream, head);
    return respondShort(
      new Response(null, {
        status: upstreamResponseStatus,
        headers: responseHeaders,
      })
    );
  }

  const body = passthroughStreamWithGracefulClose(upstream.body, req.signal);
  const tracked = trackStreamBodyBytes(body, finishStreamSlot);
  return new Response(tracked, {
    status: upstreamResponseStatus,
    headers: responseHeaders,
  });
}

function trackStreamBodyBytes(
  source: ReadableStream<Uint8Array>,
  onDone: () => void
): ReadableStream<Uint8Array> {
  const reader = source.getReader();
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    onDone();
  };
  return new ReadableStream<Uint8Array>({
    async pull(controller) {
      try {
        const { done, value } = await reader.read();
        if (done) {
          release();
          controller.close();
          return;
        }
        if (value?.byteLength) {
          recordStreamProxyBytes(value.byteLength);
          controller.enqueue(value);
        }
      } catch {
        release();
        controller.close();
      }
    },
    cancel() {
      release();
      reader.cancel().catch(() => {});
    },
  });
}
