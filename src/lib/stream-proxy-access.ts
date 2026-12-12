import {
  decodeSessionCookiePayload,
  SESSION_COOKIE_NAME,
  SESSION_COOKIE_V2_PREFIX,
} from "@/lib/auth-session-cookie";
import type { NextRequest } from "next/server";

/**
 * True when the request carries a guest IPTV session cookie we issued: an
 * AES-256-GCM encrypted `v2.` blob that decrypts and parses to Xtream creds.
 * The legacy plain base64 format is deliberately NOT accepted here — anyone can
 * forge it, so it proves nothing.
 */
export function hasValidGuestSessionCookie(req: NextRequest): boolean {
  const raw = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!raw || !raw.startsWith(SESSION_COOKIE_V2_PREFIX)) return false;
  return decodeSessionCookiePayload(raw) !== null;
}

/**
 * Gate for the media proxies (/api/stream, /api/img): signed-in NextAuth user
 * OR a valid guest session cookie. Everything else stays 401.
 */
export function isStreamProxyAuthorized(
  req: NextRequest,
  session: { user?: unknown } | null | undefined
): boolean {
  if (session?.user) return true;
  return hasValidGuestSessionCookie(req);
}
