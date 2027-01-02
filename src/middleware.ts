import { maybeBlockEmbedProxyHostRequest } from "@/lib/stream-sources/embed-proxy-host-guard";
import {
  isAmazonSilkUserAgent,
  isSamsungTvUserAgent,
  isTvClassUserAgent,
  STREAM_SAMSUNG_TV_HEADER,
  STREAM_SILK_HEADER,
  STREAM_TV_HEADER,
} from "@/lib/tv-user-agent";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

export function middleware(request: NextRequest) {
  const embedHostGuard = maybeBlockEmbedProxyHostRequest(request);
  if (embedHostGuard) {
    return embedHostGuard.status === 404 ? embedHostGuard : continueAfterEmbedHost(embedHostGuard, request);
  }

  const ua = request.headers.get("user-agent") ?? "";
  const pathname = request.nextUrl.pathname;

  /** TV browsers skip the marketing landing — it can freeze weak TV engines. */
  if (pathname === "/" && isTvClassUserAgent(ua)) {
    const url = request.nextUrl.clone();
    url.pathname = "/app";
    return NextResponse.redirect(url);
  }

  const requestHeaders = new Headers(request.headers);
  if (isTvClassUserAgent(ua)) {
    requestHeaders.set(STREAM_TV_HEADER, "1");
  } else {
    requestHeaders.delete(STREAM_TV_HEADER);
  }
  if (isAmazonSilkUserAgent(ua)) {
    requestHeaders.set(STREAM_SILK_HEADER, "1");
  } else {
    requestHeaders.delete(STREAM_SILK_HEADER);
  }
  if (isSamsungTvUserAgent(ua)) {
    requestHeaders.set(STREAM_SAMSUNG_TV_HEADER, "1");
  } else {
    requestHeaders.delete(STREAM_SAMSUNG_TV_HEADER);
  }
  return NextResponse.next({
    request: { headers: requestHeaders },
  });
}

function continueAfterEmbedHost(
  embedResponse: NextResponse,
  request: NextRequest
): NextResponse {
  const ua = request.headers.get("user-agent") ?? "";
  const requestHeaders = new Headers(request.headers);
  if (isTvClassUserAgent(ua)) {
    requestHeaders.set(STREAM_TV_HEADER, "1");
  }
  if (isAmazonSilkUserAgent(ua)) {
    requestHeaders.set(STREAM_SILK_HEADER, "1");
  }
  if (isSamsungTvUserAgent(ua)) {
    requestHeaders.set(STREAM_SAMSUNG_TV_HEADER, "1");
  }
  const next = NextResponse.next({ request: { headers: requestHeaders } });
  for (const [key, value] of embedResponse.headers) {
    next.headers.set(key, value);
  }
  return next;
}

export const config = {
  matcher: [
    /*
     * Document routes only. `/api/*` (stream segments, posters, catalogs) does
     * not read the TV headers this file sets, and running UA checks on every
     * segment burns event-loop time.
     * Also skip static assets — chunks, images, fonts.
     */
    "/((?!api(?:/|$)|_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico|woff2|css|js)$).*)",
    "/api/sources/embed-proxy/:path*",
  ],
};
