import { auth } from "@/auth";
import { validateUrlForSsrfProtection } from "@/lib/ssrf-protection";
import {
  EMBED_PROXY_BASE_PATH,
  embedProxyFrameAncestorsCsp,
  isEmbedProxyRequestHost,
} from "@/lib/stream-sources/embed-proxy-config";
import {
  buildEmbedProxyChallengedHandoffHtml,
  validateEmbedHandoffDirectUrl,
  embedProxyTokenLogHash,
  extractTemplateOrigin,
  isEmbedProxyDocumentNavigation,
  shouldEmbedProxyChallengeHandoff,
  limitEmbedProxyRequest,
  logEmbedProxyDirectHandoff,
  logEmbedProxyError,
  logEmbedProxyUpstreamResponse,
  parseSafeExtTargetUrl,
  rewriteProxiedCss,
  rewriteProxiedHtml,
  rewriteProxiedJs,
  rewriteProxiedM3u8,
  shouldLogEmbedProxyUpstreamStatus,
  verifyEmbedProxyToken,
  type EmbedProxyPathKind,
} from "@/lib/stream-sources/embed-proxy";
import {
  absorbUpstreamSetCookies,
  getEmbedProxyJarCookieHeader,
  mergeJarFromClientCookieString,
} from "@/lib/stream-sources/embed-proxy-cookie-jar";
import { userMayResolveSourceForUser } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { readStreamSourcesSiteOptions } from "@/lib/stream-sources/settings";
import { listAdminStreamSources } from "@/lib/stream-sources/store";
import type { Session } from "next-auth";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RouteContext = {
  params: Promise<{ token: string; path: string[] }>;
};

const M3U8_MAX_BYTES = 512 * 1024;
const JAR_MAX_BODY = 4096;

function notFound(): Response {
  return new Response(null, {
    status: 404,
    headers: {
      "cache-control": "private, no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}

function proxyResponseHeaders(req: NextRequest): Headers {
  const out = new Headers();
  if (isEmbedProxyRequestHost(req.headers.get("host"))) {
    out.set("Content-Security-Policy", embedProxyFrameAncestorsCsp());
  }
  return out;
}

function resolveEmbedProxyPathKind(
  isExt: boolean,
  isStaticChunk: boolean,
  lowerContentType: string
): EmbedProxyPathKind {
  if (isExt) return "_ext";
  if (isStaticChunk) return "static";
  if (lowerContentType.includes("text/html")) return "page";
  return "static";
}

function maybeLogEmbedProxyUpstream(input: {
  userId: string;
  token: string;
  upstreamStatus: number;
  pathKind: EmbedProxyPathKind;
  contentType: string;
}): void {
  if (!shouldLogEmbedProxyUpstreamStatus(input.upstreamStatus)) return;
  logEmbedProxyUpstreamResponse({
    userId: input.userId,
    tokenHash: embedProxyTokenLogHash(input.token),
    upstreamStatus: input.upstreamStatus,
    pathKind: input.pathKind,
    contentType: input.contentType,
  });
}

async function resolveProxyUserId(
  req: NextRequest,
  verifiedUserId: string
): Promise<string | null> {
  const session = await auth();
  if (session?.user?.id) {
    if (session.user.id !== verifiedUserId) return null;
    return session.user.id;
  }
  if (isEmbedProxyRequestHost(req.headers.get("host"))) {
    return verifiedUserId;
  }
  return null;
}

async function handleProxy(req: NextRequest, ctx: RouteContext): Promise<Response> {
  const { token, path: segments } = await ctx.params;
  if (!token || !segments?.length) return notFound();

  const verified = verifyEmbedProxyToken(token);
  if (!verified) return notFound();

  const userId = await resolveProxyUserId(req, verified.userId);
  if (!userId) return notFound();

  const pseudoSession = { user: { id: userId }, expires: "" } as Session;
  const [options, sourcesMode, allowed, allSources] = await Promise.all([
    readStreamSourcesSiteOptions(),
    resolveSourcesModeActive(pseudoSession),
    userMayResolveSourceForUser(userId, verified.sourceId),
    listAdminStreamSources(),
  ]);

  if (!options.braveEmbedProxyEnabled || !sourcesMode || !allowed) {
    return notFound();
  }

  const source = allSources.find(
    (s) =>
      s.id === verified.sourceId &&
      s.enabled &&
      s.protocol === "embed_player"
  );
  if (!source) return notFound();

  const upstreamOrigin =
    extractTemplateOrigin(source.embedMovieUrlTemplate) ??
    extractTemplateOrigin(source.embedTvUrlTemplate);
  if (!upstreamOrigin) return notFound();

  const proxyPrefix = `${EMBED_PROXY_BASE_PATH}/${token}`;
  const isJar = segments.length === 1 && segments[0] === "_jar";

  if (isJar) {
    if (req.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: proxyResponseHeaders(req),
      });
    }
    if (req.method !== "POST") return notFound();
    const raw = await req.text();
    if (raw.length > JAR_MAX_BODY) return notFound();
    mergeJarFromClientCookieString(token, raw);
    const headers = proxyResponseHeaders(req);
    headers.set("cache-control", "private, no-store");
    return new Response(null, { status: 204, headers });
  }

  const rl = limitEmbedProxyRequest(userId);
  if (!rl.ok) {
    return new Response("Too Many Requests", {
      status: 429,
      headers: {
        "retry-after": String(rl.retryAfterSec),
        "cache-control": "private, no-store",
      },
    });
  }

  const isExt = segments.length === 1 && segments[0] === "_ext";
  let targetUrl: URL;

  if (isExt) {
    if (req.method !== "GET" && req.method !== "HEAD") return notFound();
    const safeExt = parseSafeExtTargetUrl(req.nextUrl.searchParams.get("u"));
    if (!safeExt) return notFound();
    targetUrl = safeExt;
  } else {
    const joinedPath = "/" + segments.join("/");
    if (joinedPath.includes("..")) return notFound();
    const search = new URLSearchParams(req.nextUrl.searchParams);
    const qs = search.toString();
    try {
      targetUrl = new URL(`${upstreamOrigin}${joinedPath}${qs ? `?${qs}` : ""}`);
      validateUrlForSsrfProtection(targetUrl, "stream");
    } catch {
      return notFound();
    }
    if (targetUrl.origin !== upstreamOrigin) return notFound();
  }

  const fwdHeaders = new Headers();
  const ua = req.headers.get("user-agent");
  if (ua) fwdHeaders.set("user-agent", ua);
  fwdHeaders.set("accept", req.headers.get("accept") || "*/*");
  fwdHeaders.set(
    "accept-language",
    req.headers.get("accept-language") || "en-US,en;q=0.9"
  );
  fwdHeaders.set(
    "referer",
    isExt ? `${upstreamOrigin}/` : targetUrl.href
  );
  if (isExt || req.headers.get("origin")) {
    fwdHeaders.set("origin", upstreamOrigin);
  }
  const contentType = req.headers.get("content-type");
  if (contentType) fwdHeaders.set("content-type", contentType);
  const range = req.headers.get("range");
  if (range) fwdHeaders.set("range", range);

  if (!isExt) {
    const jarCookies = getEmbedProxyJarCookieHeader(token);
    if (jarCookies) fwdHeaders.set("cookie", jarCookies);
    req.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (lower.startsWith("x-")) {
        fwdHeaders.set(key, value);
      }
    });
  }

  let body: ArrayBuffer | undefined;
  if (req.method !== "GET" && req.method !== "HEAD" && req.method !== "OPTIONS") {
    body = await req.arrayBuffer();
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl.href, {
      method: req.method,
      headers: fwdHeaders,
      body: body && body.byteLength > 0 ? body : undefined,
      redirect: "manual",
    });
  } catch (err) {
    logEmbedProxyError(
      userId,
      err instanceof Error ? err.message : "upstream_fetch_failed"
    );
    return new Response("Bad Gateway", {
      status: 502,
      headers: { "cache-control": "private, no-store" },
    });
  }

  const outHeaders = proxyResponseHeaders(req);
  const upCt = upstream.headers.get("content-type") || "";
  const lowerCt = upCt.toLowerCase();
  if (upCt) outHeaders.set("content-type", upCt);
  outHeaders.set("x-robots-tag", "noindex, nofollow");

  const isStaticChunk = !isExt && segments[0] === "_next" && segments[1] === "static";
  const documentNavigation = isEmbedProxyDocumentNavigation({
    secFetchDest: req.headers.get("sec-fetch-dest"),
    accept: req.headers.get("accept"),
  });
  const pathKind = resolveEmbedProxyPathKind(isExt, isStaticChunk, lowerCt);
  const logCtx = {
    userId,
    token,
    upstreamStatus: upstream.status,
    pathKind,
    contentType: upCt,
  };
  outHeaders.set(
    "cache-control",
    isStaticChunk ? "private, max-age=300" : "private, no-store"
  );

  if (!isExt) {
    const setCookies =
      typeof upstream.headers.getSetCookie === "function"
        ? upstream.headers.getSetCookie()
        : upstream.headers.get("set-cookie")
          ? [upstream.headers.get("set-cookie")!]
          : [];
    absorbUpstreamSetCookies(token, setCookies);
  }

  const loc = upstream.headers.get("location");
  if (loc) {
    try {
      const resolved = new URL(loc, targetUrl.href);
      if (resolved.origin === upstreamOrigin) {
        outHeaders.set(
          "location",
          `${proxyPrefix}${resolved.pathname}${resolved.search}`
        );
      } else if (isExt && resolved.protocol === "https:") {
        outHeaders.set(
          "location",
          `${proxyPrefix}/_ext?u=${encodeURIComponent(resolved.href)}`
        );
      }
    } catch {
      outHeaders.delete("location");
    }
  }

  if (isExt) {
    const cr = upstream.headers.get("content-range");
    if (cr) outHeaders.set("content-range", cr);
    const ar = upstream.headers.get("accept-ranges");
    if (ar) outHeaders.set("accept-ranges", ar);

    const cl = Number.parseInt(upstream.headers.get("content-length") || "", 10);
    const maybePlaylist =
      req.method === "GET" &&
      (!Number.isFinite(cl) || cl <= M3U8_MAX_BYTES) &&
      (upCt.includes("mpegurl") ||
        targetUrl.pathname.includes(".m3u8") ||
        targetUrl.pathname.includes("playlist"));

    if (maybePlaylist) {
      const buf = Buffer.from(await upstream.arrayBuffer());
      if (
        buf.length <= M3U8_MAX_BYTES &&
        buf.subarray(0, 7).toString("utf8") === "#EXTM3U"
      ) {
        const rewritten = rewriteProxiedM3u8(
          buf.toString("utf8"),
          targetUrl.href,
          proxyPrefix
        );
        maybeLogEmbedProxyUpstream(logCtx);
        return new Response(rewritten, {
          status: upstream.status,
          headers: outHeaders,
        });
      }
      maybeLogEmbedProxyUpstream(logCtx);
      return new Response(buf, {
        status: upstream.status,
        headers: outHeaders,
      });
    }

    if (Number.isFinite(cl)) outHeaders.set("content-length", String(cl));
    maybeLogEmbedProxyUpstream(logCtx);
    return new Response(upstream.body, {
      status: upstream.status,
      headers: outHeaders,
    });
  }

  if (lowerCt.includes("text/html")) {
    const cfMitigated = upstream.headers.get("cf-mitigated");
    if (
      shouldEmbedProxyChallengeHandoff({
        isExt,
        documentNavigation,
        upstreamStatus: upstream.status,
        contentType: upCt,
        cfMitigated,
      })
    ) {
      const validatedDirect = validateEmbedHandoffDirectUrl(
        verified.directUrl,
        source
      );
      if (!validatedDirect) {
        maybeLogEmbedProxyUpstream(logCtx);
        return new Response(null, {
          status: 502,
          headers: { "cache-control": "private, no-store" },
        });
      }
      logEmbedProxyDirectHandoff({
        userId,
        tokenHash: embedProxyTokenLogHash(token),
        upstreamStatus: upstream.status,
        pathKind,
      });
      const handoff = buildEmbedProxyChallengedHandoffHtml(verified.sourceId);
      outHeaders.set("cache-control", "private, no-store");
      return new Response(handoff, {
        status: 200,
        headers: outHeaders,
      });
    }
    const text = await upstream.text();
    const rewritten = rewriteProxiedHtml(text, upstreamOrigin, proxyPrefix, token);
    maybeLogEmbedProxyUpstream(logCtx);
    return new Response(rewritten, {
      status: upstream.status,
      headers: outHeaders,
    });
  }
  if (lowerCt.includes("text/css")) {
    const text = await upstream.text();
    const rewritten = rewriteProxiedCss(text, upstreamOrigin, proxyPrefix);
    maybeLogEmbedProxyUpstream(logCtx);
    return new Response(rewritten, {
      status: upstream.status,
      headers: outHeaders,
    });
  }
  if (lowerCt.includes("javascript")) {
    const text = await upstream.text();
    const dest = req.headers.get("sec-fetch-dest");
    const isWorker =
      dest === "worker" ||
      dest === "sharedworker" ||
      segments.some((s) => s.includes("worker"));
    const rewritten = rewriteProxiedJs(text, upstreamOrigin, proxyPrefix, isWorker);
    maybeLogEmbedProxyUpstream(logCtx);
    return new Response(rewritten, {
      status: upstream.status,
      headers: outHeaders,
    });
  }

  maybeLogEmbedProxyUpstream(logCtx);
  return new Response(upstream.body, {
    status: upstream.status,
    headers: outHeaders,
  });
}

export async function GET(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}

export async function HEAD(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}

export async function POST(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}

export async function OPTIONS(req: NextRequest, ctx: RouteContext) {
  return handleProxy(req, ctx);
}