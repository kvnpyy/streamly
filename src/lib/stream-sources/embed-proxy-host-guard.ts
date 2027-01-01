import {
  EMBED_PROXY_BASE_PATH,
  embedProxyFrameAncestorsCsp,
  isEmbedProxyRequestHost,
} from "@/lib/stream-sources/embed-proxy-config";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

const notFound = new NextResponse(null, {
  status: 404,
  headers: {
    "cache-control": "private, no-store",
    "x-robots-tag": "noindex, nofollow",
  },
});

/** When EMBED_PROXY_ORIGIN is set, that host may only serve the embed proxy API. */
export function maybeBlockEmbedProxyHostRequest(
  request: NextRequest
): NextResponse | null {
  if (!isEmbedProxyRequestHost(request.headers.get("host"))) {
    return null;
  }
  const pathname = request.nextUrl.pathname;
  if (!pathname.startsWith(`${EMBED_PROXY_BASE_PATH}/`)) {
    return notFound;
  }
  const response = NextResponse.next();
  response.headers.set("Content-Security-Policy", embedProxyFrameAncestorsCsp());
  response.headers.set("X-Frame-Options", "DENY");
  return response;
}