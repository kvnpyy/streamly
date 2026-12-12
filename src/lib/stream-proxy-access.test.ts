import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import {
  encodeLegacyPlainSessionCookie,
  encodeSessionCookiePayload,
  SESSION_COOKIE_NAME,
} from "@/lib/auth-session-cookie";
import {
  hasValidGuestSessionCookie,
  isStreamProxyAuthorized,
} from "./stream-proxy-access";

const creds = {
  server: "http://example.com:8080",
  username: "guest-test",
  password: "not-a-real-password",
};

function reqWithCookie(value?: string): NextRequest {
  const headers: Record<string, string> = {};
  if (value !== undefined) headers.cookie = `${SESSION_COOKIE_NAME}=${value}`;
  return new NextRequest("https://example.test/api/stream?u=x", { headers });
}

describe("isStreamProxyAuthorized", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows a signed-in NextAuth user without any cookie", () => {
    expect(isStreamProxyAuthorized(reqWithCookie(), { user: { id: "u1" } })).toBe(true);
  });

  it("allows a guest with a valid encrypted session cookie", () => {
    vi.stubEnv("STREAM_SESSION_SECRET", "unit-test-secret-aaaaaaaaaaaa");
    const cookie = encodeSessionCookiePayload(creds);
    expect(isStreamProxyAuthorized(reqWithCookie(cookie), null)).toBe(true);
    expect(isStreamProxyAuthorized(reqWithCookie(cookie), {})).toBe(true);
  });

  it("rejects a request with no session and no cookie (401 path)", () => {
    expect(isStreamProxyAuthorized(reqWithCookie(), null)).toBe(false);
    expect(isStreamProxyAuthorized(reqWithCookie(), undefined)).toBe(false);
  });

  it("rejects garbage cookies", () => {
    for (const junk of ["garbage", "v2.", "v2.garbage", "v2.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", "x".repeat(300)]) {
      expect(hasValidGuestSessionCookie(reqWithCookie(junk))).toBe(false);
      expect(isStreamProxyAuthorized(reqWithCookie(junk), null)).toBe(false);
    }
  });

  it("rejects the forgeable legacy plain cookie", () => {
    const legacy = encodeLegacyPlainSessionCookie(creds);
    expect(isStreamProxyAuthorized(reqWithCookie(legacy), null)).toBe(false);
  });

  it("rejects an encrypted cookie made with a different secret", () => {
    vi.stubEnv("STREAM_SESSION_SECRET", "unit-test-secret-aaaaaaaaaaaa");
    const cookie = encodeSessionCookiePayload(creds);
    vi.stubEnv("STREAM_SESSION_SECRET", "unit-test-secret-bbbbbbbbbbbb");
    expect(isStreamProxyAuthorized(reqWithCookie(cookie), null)).toBe(false);
  });

  it("rejects a tampered encrypted cookie", () => {
    vi.stubEnv("STREAM_SESSION_SECRET", "unit-test-secret-aaaaaaaaaaaa");
    const cookie = encodeSessionCookiePayload(creds);
    const flipped = cookie.slice(0, -2) + (cookie.endsWith("AA") ? "BB" : "AA");
    expect(isStreamProxyAuthorized(reqWithCookie(flipped), null)).toBe(false);
  });
});
