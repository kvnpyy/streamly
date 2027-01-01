import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const authMock = vi.fn();
const readOptionsMock = vi.fn();
const resolveSourcesModeMock = vi.fn();
const userMayResolveMock = vi.fn();
const listSourcesMock = vi.fn();

vi.mock("@/auth", () => ({
  auth: (...args: unknown[]) => authMock(...args),
}));

vi.mock("@/lib/stream-sources/settings", () => ({
  readStreamSourcesSiteOptions: (...args: unknown[]) => readOptionsMock(...args),
}));

vi.mock("@/lib/stream-sources/mode", () => ({
  resolveSourcesModeActive: (...args: unknown[]) => resolveSourcesModeMock(...args),
}));

vi.mock("@/lib/stream-sources/grants", () => ({
  userMayResolveSource: (...args: unknown[]) => userMayResolveMock(...args),
}));

vi.mock("@/lib/stream-sources/store", () => ({
  listAdminStreamSources: (...args: unknown[]) => listSourcesMock(...args),
}));

import {
  clearEmbedProxyRateLimitBuckets,
  createEmbedProxyToken,
  filterUpstreamRequestCookies,
  rewriteProxiedHtml,
  rewriteProxiedJs,
  rewriteProxiedM3u8,
  rewriteUpstreamSetCookie,
  verifyEmbedProxyToken,
} from "@/lib/stream-sources/embed-proxy";
import {
  selectEmbedFrameSrc,
  syncEmbedTestSessionFlag,
} from "@/lib/stream-sources/embed-fallback";
import { embedOriginFromUrl } from "@/lib/stream-sources/embed-events";
import { GET } from "@/app/api/sources/embed-proxy/[token]/[...path]/route";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";

const SAMPLE_SOURCE = {
  id: "src-1",
  name: "Private Embed",
  enabled: true,
  baseUrl: "",
  protocol: "embed_player" as const,
  embedMovieUrlTemplate: "https://embed.example.test/embed/movie/{tmdbId}",
  embedTvUrlTemplate: "https://embed.example.test/embed/tv/{tmdbId}/{season}/{episode}",
  sortOrder: 0,
};

function makeProxyRequest(
  token: string,
  subpath: string,
  opts: { ua?: string; cookie?: string; query?: string } = {}
): NextRequest {
  const qs = opts.query ? `?${opts.query}` : "";
  const url = `https://iptvwebplayer.org/api/sources/embed-proxy/${token}/${subpath}${qs}`;
  const headers = new Headers();
  if (opts.ua) headers.set("user-agent", opts.ua);
  if (opts.cookie) headers.set("cookie", opts.cookie);
  return new NextRequest(url, { method: "GET", headers });
}

describe("embed-proxy token and redaction", () => {
  it("creates an opaque token without leaking any source URL or host", () => {
    const token = createEmbedProxyToken({
      userId: "user-1",
      sourceId: "src-1",
    });
    expect(token).not.toContain("embed.example.test");
    const rawPayload = Buffer.from(token.split(".")[0]!, "base64url").toString("utf8");
    expect(rawPayload).not.toContain("example.test");
    const verified = verifyEmbedProxyToken(token);
    expect(verified).toEqual({ userId: "user-1", sourceId: "src-1" });
  });

  it("rejects tampered and expired tokens", () => {
    const token = createEmbedProxyToken({
      userId: "user-1",
      sourceId: "src-1",
      nowMs: 1_000,
      ttlMs: 1_000,
    });
    expect(verifyEmbedProxyToken(token, 5_000)).toBeNull();
    expect(verifyEmbedProxyToken(`${token}x`, 1_500)).toBeNull();
  });

  it("scrubs upstream origin from HTML and JS and rewrites root-relative assets", () => {
    const prefix = "/api/sources/embed-proxy/tok1";
    const html = `<html><head><link href="/_next/a.css" /><script src="https://embed.example.test/_next/b.js"></script></head><body></body></html>`;
    const outHtml = rewriteProxiedHtml(html, "https://embed.example.test", prefix);
    expect(outHtml).not.toContain("embed.example.test");
    expect(outHtml).toContain(`href="${prefix}/_next/a.css"`);
    expect(outHtml).toContain(`src="${prefix}/_next/b.js"`);
    expect(outHtml).toContain("history.replaceState");

    const js = `fetch("https://embed.example.test/api/c/bootstrap");`;
    const outJs = rewriteProxiedJs(js, "https://embed.example.test", prefix, false);
    expect(outJs).not.toContain("embed.example.test");
  });

  it("rewrites HLS playlists to route relative entries through _ext", () => {
    const prefix = "/api/sources/embed-proxy/tok1";
    const m3u = [
      "#EXTM3U",
      '#EXT-X-MAP:URI="init.mp4"',
      "1080p/playlist.jpg",
    ].join("\n");
    const out = rewriteProxiedM3u8(
      m3u,
      "https://cdn.example.test/hls/abc/master.m3u8",
      prefix
    );
    expect(out).toContain(
      `URI="${prefix}/_ext?u=${encodeURIComponent("https://cdn.example.test/hls/abc/init.mp4")}"`
    );
    expect(out).toContain(
      `${prefix}/_ext?u=${encodeURIComponent("https://cdn.example.test/hls/abc/1080p/playlist.jpg")}`
    );
  });

  it("strips Streamly session cookies upstream and scopes upstream Set-Cookie", () => {
    const filtered = filterUpstreamRequestCookies(
      "__Secure-authjs.session-token=secret; next-auth.csrf-token=x; streamly_brave_mobile=1; __ddg1_=abc; cs_ac=tok"
    );
    expect(filtered).not.toContain("authjs");
    expect(filtered).not.toContain("next-auth");
    expect(filtered).not.toContain("streamly_brave_mobile");
    expect(filtered).toContain("__ddg1_=abc");
    expect(filtered).toContain("cs_ac=tok");

    const rewritten = rewriteUpstreamSetCookie(
      "cs_ac=tok; Domain=.embed.example.test; Path=/; HttpOnly; SameSite=None; Secure",
      true
    );
    expect(rewritten).not.toContain("embed.example.test");
    expect(rewritten).toContain("Path=/api/sources/embed-proxy/");
    expect(rewritten).toContain("SameSite=Lax");
    expect(rewritten).toContain("Secure");
  });
});

describe("embed-proxy route gating", () => {
  const token = createEmbedProxyToken({ userId: "user-1", sourceId: "src-1" });

  beforeEach(() => {
    vi.restoreAllMocks();
    clearEmbedProxyRateLimitBuckets();
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    readOptionsMock.mockResolvedValue({
      iptvFallbackEnabled: true,
      braveEmbedProxyEnabled: true,
    });
    resolveSourcesModeMock.mockResolvedValue(true);
    userMayResolveMock.mockResolvedValue(true);
    listSourcesMock.mockResolvedValue([SAMPLE_SOURCE]);
  });

  it("returns 404 when unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA, query: "bm=1" }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 when Sources mode is off", async () => {
    resolveSourcesModeMock.mockResolvedValue(false);
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA, query: "bm=1" }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 when user has no source grant", async () => {
    userMayResolveMock.mockResolvedValue(false);
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA, query: "bm=1" }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 for desktop user-agent even with Brave signal", async () => {
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: DESKTOP_UA, query: "bm=1" }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 for mobile user-agent without Brave client signal", async () => {
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 when admin Brave embed proxy setting is off", async () => {
    readOptionsMock.mockResolvedValue({
      iptvFallbackEnabled: true,
      braveEmbedProxyEnabled: false,
    });
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA, query: "bm=1" }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 when token belongs to another user", async () => {
    authMock.mockResolvedValue({ user: { id: "user-2" } });
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA, query: "bm=1" }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("blocks SSRF targets on _ext", async () => {
    const res = await GET(
      makeProxyRequest(token, "_ext", {
        ua: IPHONE_UA,
        cookie: "streamly_brave_mobile=1",
        query: `u=${encodeURIComponent("https://169.254.169.254/latest/meta-data/")}`,
      }),
      { params: Promise.resolve({ token, path: ["_ext"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("proxies and rewrites HTML for an eligible Brave mobile granted user", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        '<html><head><script src="/_next/app.js"></script></head><body>ok</body></html>',
        {
          status: 200,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "set-cookie": "cs_ac=abc; Domain=.embed.example.test; Path=/; HttpOnly",
          },
        }
      )
    );

    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", {
        ua: IPHONE_UA,
        cookie: "__Secure-authjs.session-token=secret; cs_ac=old",
        query: "bm=1",
      }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).not.toContain("embed.example.test");
    expect(body).toContain(`/api/sources/embed-proxy/${token}/_next/app.js`);
    const forwardedHeaders = fetchSpy.mock.calls[0]?.[1]?.headers as Headers;
    expect(forwardedHeaders.get("cookie") || "").not.toContain("authjs");
    expect(forwardedHeaders.get("cookie") || "").toContain("cs_ac=old");
  });
});

describe("client embed proxy selection and embedTest persistence", () => {
  it("selects proxySrc only on Brave mobile in default variant", () => {
    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed.example.test/embed/movie/550",
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        braveMobile: true,
        activeVariant: "default",
      })
    ).toEqual({
      src: "/api/sources/embed-proxy/tok/embed/movie/550?bm=1",
      usingProxy: true,
    });

    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed.example.test/embed/movie/550",
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        braveMobile: false,
        activeVariant: "default",
      })
    ).toEqual({
      src: "https://embed.example.test/embed/movie/550",
      usingProxy: false,
    });

    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed.example.test/embed/movie/550",
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        braveMobile: true,
        activeVariant: "no-sandbox",
      })
    ).toEqual({
      src: "https://embed.example.test/embed/movie/550",
      usingProxy: false,
    });
  });

  it("persists embedTest=1 in sessionStorage across navigations", () => {
    const store = new Map<string, string>();
    const fakeStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
    };
    expect(syncEmbedTestSessionFlag("", fakeStorage)).toBe(false);
    expect(syncEmbedTestSessionFlag("?embedTest=1", fakeStorage)).toBe(true);
    expect(syncEmbedTestSessionFlag("", fakeStorage)).toBe(true);
  });

  it("resolves same-origin relative proxy URLs in embedOriginFromUrl", () => {
    expect(
      embedOriginFromUrl(
        "/api/sources/embed-proxy/tok/embed/movie/550",
        "https://iptvwebplayer.org"
      )
    ).toBe("https://iptvwebplayer.org");
  });
});
