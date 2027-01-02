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
  userMayResolveSourceForUser: (...args: unknown[]) => userMayResolveMock(...args),
}));

vi.mock("@/lib/stream-sources/store", () => ({
  listAdminStreamSources: (...args: unknown[]) => listSourcesMock(...args),
}));

import {
  buildProxyBootstrapScript,
  clearEmbedProxyRateLimitBuckets,
  createEmbedProxyToken,
  embedProxyTokenLogHash,
  filterUpstreamRequestCookies,
  rewriteProxiedHtml,
  rewriteProxiedJs,
  rewriteProxiedM3u8,
  buildEmbedProxyChallengedHandoffHtml,
  validateEmbedHandoffDirectUrl,
  isEmbedProxyDocumentNavigation,
  isEmbedProxyPageChallengeRefusal,
  shouldEmbedProxyChallengeHandoff,
  shouldLogEmbedProxyUpstreamStatus,
  verifyEmbedProxyToken,
} from "@/lib/stream-sources/embed-proxy";
import {
  absorbUpstreamSetCookies,
  clearEmbedProxyCookieJars,
  getEmbedProxyJarCookieHeader,
} from "@/lib/stream-sources/embed-proxy-cookie-jar";
import { selectEmbedFrameSrc } from "@/lib/stream-sources/embed-fallback";
import { embedOriginFromUrl } from "@/lib/stream-sources/embed-events";
import { GET, POST } from "@/app/api/sources/embed-proxy/[token]/[...path]/route";

const IPHONE_UA =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36";
const IFRAME_NAV = {
  secFetchDest: "iframe",
  accept: "text/html,application/xhtml+xml",
};

const TEST_DIRECT_URL = "https://embed.example.test/embed/movie/550";

function testProxyToken(
  overrides: Partial<Parameters<typeof createEmbedProxyToken>[0]> = {}
) {
  return createEmbedProxyToken({
    userId: "user-1",
    sourceId: "src-1",
    directUrl: TEST_DIRECT_URL,
    ...overrides,
  });
}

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
  opts: {
    ua?: string;
    cookie?: string;
    host?: string;
    query?: string;
    secFetchDest?: string;
    accept?: string;
  } = {}
): NextRequest {
  const host = opts.host ?? "iptvwebplayer.org";
  const qs = opts.query ? `?${opts.query}` : "";
  const url = `https://${host}/api/sources/embed-proxy/${token}/${subpath}${qs}`;
  const headers = new Headers();
  if (opts.ua) headers.set("user-agent", opts.ua);
  if (opts.cookie) headers.set("cookie", opts.cookie);
  if (opts.secFetchDest) headers.set("sec-fetch-dest", opts.secFetchDest);
  if (opts.accept) headers.set("accept", opts.accept);
  headers.set("host", host);
  return new NextRequest(url, { method: "GET", headers });
}

describe("embed-proxy challenge refusal detection", () => {
  it("treats iframe and document Sec-Fetch-Dest as navigation", () => {
    expect(
      isEmbedProxyDocumentNavigation({
        secFetchDest: "iframe",
        accept: "*/*",
      })
    ).toBe(true);
    expect(
      isEmbedProxyDocumentNavigation({
        secFetchDest: "empty",
        accept: "*/*",
      })
    ).toBe(false);
    expect(
      isEmbedProxyDocumentNavigation({
        secFetchDest: null,
        accept: "text/html,application/xhtml+xml",
      })
    ).toBe(true);
  });

  it("requires document navigation for challenge handoff", () => {
    expect(
      shouldEmbedProxyChallengeHandoff({
        isExt: false,
        documentNavigation: false,
        upstreamStatus: 403,
        contentType: "text/html",
        cfMitigated: null,
      })
    ).toBe(false);
    expect(
      shouldEmbedProxyChallengeHandoff({
        isExt: false,
        documentNavigation: true,
        upstreamStatus: 403,
        contentType: "text/html",
        cfMitigated: null,
      })
    ).toBe(true);
  });

  it("detects nginx-style html 403 on page paths", () => {
    expect(
      isEmbedProxyPageChallengeRefusal({
        upstreamStatus: 403,
        pathKind: "page",
        contentType: "text/html; charset=utf-8",
        cfMitigated: null,
      })
    ).toBe(true);
    expect(
      isEmbedProxyPageChallengeRefusal({
        upstreamStatus: 403,
        pathKind: "_ext",
        contentType: "text/html",
        cfMitigated: null,
      })
    ).toBe(false);
  });

  it("builds postMessage handoff without echoing upstream error bodies", () => {
    const html = buildEmbedProxyChallengedHandoffHtml("src-1");
    expect(html).toContain("streamly:embed-challenged");
    expect(html).not.toContain("403 Forbidden");
    expect(html).not.toContain("location.replace");
  });

  it("escapes hostile sourceId values in the JSON script payload", () => {
    const hostile = '</script><script>alert(1)//';
    const html = buildEmbedProxyChallengedHandoffHtml(hostile);
    expect(html).not.toContain("</script><script>");
    expect(html).toContain("\\u003c/script>");
    const match = html.match(
      /<script type="application\/json" id="streamly-handoff-data">([\s\S]*?)<\/script>/
    );
    expect(match).toBeTruthy();
    const data = JSON.parse(match![1]!);
    expect(data.sourceId).toBe(hostile);
  });

  it("validates https handoff URLs against template origins only", () => {
    expect(
      validateEmbedHandoffDirectUrl(TEST_DIRECT_URL, SAMPLE_SOURCE)
    ).toBe(TEST_DIRECT_URL);
    expect(
      validateEmbedHandoffDirectUrl("http://embed.example.test/embed/movie/550", SAMPLE_SOURCE)
    ).toBeNull();
    expect(
      validateEmbedHandoffDirectUrl("https://evil.example/embed/movie/550", SAMPLE_SOURCE)
    ).toBeNull();
  });
});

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

  it("does not strip the proxy prefix from location (reload stays proxied)", () => {
    const script = buildProxyBootstrapScript("/api/sources/embed-proxy/tok1");
    expect(script).not.toContain("history.replaceState");
    expect(script).not.toContain("location.pathname");
    expect(script).toContain("L.assign");
    expect(script).toContain("/_jar");
    expect(script).toContain("Document.prototype");
  });

  it("seeds the document.cookie shim from the jar and omits HttpOnly cookies", () => {
    clearEmbedProxyCookieJars();
    const token = createEmbedProxyToken({ userId: "user-1", sourceId: "src-1" });
    const prefix = `/api/sources/embed-proxy/${token}`;
    absorbUpstreamSetCookies(token, [
      "gate=1; Path=/; HttpOnly",
      "cs_ac=visible; Path=/",
    ]);
    const html = rewriteProxiedHtml(
      "<html><head></head><body></body></html>",
      "https://embed.example.test",
      prefix,
      token
    );
    expect(html).toContain('"cs_ac":"visible"');
    expect(html).not.toContain('"gate"');
    expect(html).not.toContain("HttpOnly");
  });

  it("records client script cookie writes via the _jar endpoint", async () => {
    clearEmbedProxyCookieJars();
    const token = createEmbedProxyToken({ userId: "user-1", sourceId: "src-1" });
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    readOptionsMock.mockResolvedValue({
      iptvFallbackEnabled: true,
      braveEmbedProxyEnabled: true,
    });
    resolveSourcesModeMock.mockResolvedValue(true);
    userMayResolveMock.mockResolvedValue(true);
    listSourcesMock.mockResolvedValue([SAMPLE_SOURCE]);

    const jarReq = new NextRequest(
      `https://iptvwebplayer.org/api/sources/embed-proxy/${token}/_jar`,
      {
        method: "POST",
        headers: {
          host: "iptvwebplayer.org",
          "content-type": "text/plain;charset=UTF-8",
        },
        body: "client=1; theme=light",
      }
    );
    const jarRes = await POST(jarReq, {
      params: Promise.resolve({ token, path: ["_jar"] }),
    });
    expect(jarRes.status).toBe(204);
    expect(getEmbedProxyJarCookieHeader(token)).toBe("client=1; theme=light");
  });

  it("logs non-success upstream responses without hosts or URLs", async () => {
    const token = testProxyToken();
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});
    authMock.mockResolvedValue({ user: { id: "user-1" } });
    readOptionsMock.mockResolvedValue({
      iptvFallbackEnabled: true,
      braveEmbedProxyEnabled: true,
    });
    resolveSourcesModeMock.mockResolvedValue(true);
    userMayResolveMock.mockResolvedValue(true);
    listSourcesMock.mockResolvedValue([SAMPLE_SOURCE]);

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("Forbidden", {
        status: 403,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );

    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", {
        ua: IPHONE_UA,
        ...IFRAME_NAV,
      }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(200);
    expect(shouldLogEmbedProxyUpstreamStatus(403)).toBe(true);
    expect(shouldLogEmbedProxyUpstreamStatus(302)).toBe(false);

    const logged = warnSpy.mock.calls
      .map((c) => c[0])
      .find(
        (line) =>
          typeof line === "string" && line.includes("embed_proxy_direct_handoff")
      );
    expect(logged).toBeDefined();
    const parsed = JSON.parse(String(logged));
    expect(parsed.upstreamStatus).toBe(403);
    expect(parsed.pathKind).toBe("page");
    expect(parsed.tokenHash).toBe(embedProxyTokenLogHash(token));
    expect(JSON.stringify(parsed)).not.toContain("embed.example.test");
    expect(JSON.stringify(parsed)).not.toMatch(/https?:\/\//);

    warnSpy.mockRestore();
    fetchSpy.mockRestore();
  });

  it("scrubs upstream origin from HTML and JS and rewrites root-relative assets", () => {
    const prefix = "/api/sources/embed-proxy/tok1";
    const html = `<html><head><link href="/_next/a.css" /><script src="https://embed.example.test/_next/b.js"></script></head><body></body></html>`;
    const outHtml = rewriteProxiedHtml(html, "https://embed.example.test", prefix);
    expect(outHtml).not.toContain("embed.example.test");
    expect(outHtml).toContain(`href="${prefix}/_next/a.css"`);
    expect(outHtml).toContain(`src="${prefix}/_next/b.js"`);
    expect(outHtml).not.toContain("history.replaceState");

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

  it("filters Streamly session cookies from browser cookie forwarding helper", () => {
    const filtered = filterUpstreamRequestCookies(
      "__Secure-authjs.session-token=secret; next-auth.csrf-token=x; __ddg1_=abc; cs_ac=tok"
    );
    expect(filtered).not.toContain("authjs");
    expect(filtered).not.toContain("next-auth");
    expect(filtered).toContain("__ddg1_=abc");
    expect(filtered).toContain("cs_ac=tok");
  });
});

describe("embed-proxy route gating", () => {
  const token = testProxyToken();

  beforeEach(() => {
    vi.restoreAllMocks();
    clearEmbedProxyRateLimitBuckets();
    clearEmbedProxyCookieJars();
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
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 when Sources mode is off", async () => {
    resolveSourcesModeMock.mockResolvedValue(false);
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 when user has no source grant", async () => {
    userMayResolveMock.mockResolvedValue(false);
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 200 for iOS Safari when the toggle is on and the user is granted", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html><body>ok</body></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(200);
    fetchSpy.mockRestore();
  });

  it("returns 200 for desktop Safari-class UA (not Brave-gated)", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html><body>ok</body></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: DESKTOP_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(200);
    fetchSpy.mockRestore();
  });

  it("returns 404 when admin embed proxy setting is off", async () => {
    readOptionsMock.mockResolvedValue({
      iptvFallbackEnabled: true,
      braveEmbedProxyEnabled: false,
    });
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("returns 404 when token belongs to another user session", async () => {
    authMock.mockResolvedValue({ user: { id: "user-2" } });
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("authorizes via token alone on the embed proxy host without a session cookie", async () => {
    authMock.mockResolvedValue(null);
    const prev = process.env.EMBED_PROXY_ORIGIN;
    process.env.EMBED_PROXY_ORIGIN = "https://embed.iptvwebplayer.org";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html><body>ok</body></html>", {
        status: 200,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", {
        ua: IPHONE_UA,
        host: "embed.iptvwebplayer.org",
      }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(200);
    fetchSpy.mockRestore();
    if (prev === undefined) delete process.env.EMBED_PROXY_ORIGIN;
    else process.env.EMBED_PROXY_ORIGIN = prev;
  });

  it("blocks SSRF targets on _ext", async () => {
    const res = await GET(
      makeProxyRequest(token, "_ext", {
        ua: IPHONE_UA,
        cookie: "cs_ac=1",
        query: `u=${encodeURIComponent("https://169.254.169.254/latest/meta-data/")}`,
      }),
      { params: Promise.resolve({ token, path: ["_ext"] }) }
    );
    expect(res.status).toBe(404);
  });

  it("stores upstream Set-Cookie in the server jar and replays on the next hop", async () => {
    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValueOnce(
        new Response("<html><head></head><body>gate</body></html>", {
          status: 200,
          headers: {
            "content-type": "text/html; charset=utf-8",
            "set-cookie": "gate=1; Path=/; HttpOnly; SameSite=Lax",
          },
        })
      )
      .mockResolvedValueOnce(
        new Response("<html><head></head><body>ok</body></html>", {
          status: 200,
          headers: { "content-type": "text/html; charset=utf-8" },
        })
      );

    const first = await GET(
      makeProxyRequest(token, "embed/gated/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "gated", "movie", "550"] }) }
    );
    expect(first.status).toBe(200);
    expect(first.headers.getSetCookie?.() ?? []).toEqual([]);
    expect(getEmbedProxyJarCookieHeader(token)).toBe("gate=1");

    const second = await GET(
      makeProxyRequest(token, "embed/gated/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "gated", "movie", "550"] }) }
    );
    expect(second.status).toBe(200);
    const hop2Headers = fetchSpy.mock.calls[1]?.[1]?.headers as Headers;
    expect(hop2Headers.get("cookie")).toBe("gate=1");
    fetchSpy.mockRestore();
  });

  it("hands off with challenged postMessage when upstream returns a page-level 403 HTML refusal", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response(
        "<html><head><title>403 Forbidden</title></head><body><h1>403 Forbidden</h1><center>nginx/1.28.3 (Ubuntu)</center></body></html>",
        {
          status: 403,
          headers: { "content-type": "text/html; charset=utf-8" },
        }
      )
    );

    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", {
        ua: IPHONE_UA,
        secFetchDest: "iframe",
        accept: "text/html",
      }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).not.toContain("nginx/1.28.3");
    expect(body).toContain("streamly:embed-challenged");
    expect(body).not.toContain("https://");
    expect(body).not.toContain("location.replace");
    fetchSpy.mockRestore();
  });

  it("does not hand off on a static asset 403 HTML refusal", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html>403</html>", {
        status: 403,
        headers: { "content-type": "text/html" },
      })
    );
    const res = await GET(
      makeProxyRequest(token, "_next/static/chunk.js", {
        ua: IPHONE_UA,
        accept: "*/*",
      }),
      {
        params: Promise.resolve({
          token,
          path: ["_next", "static", "chunk.js"],
        }),
      }
    );
    expect(res.status).toBe(403);
    const body = await res.text();
    expect(body).not.toContain("streamly:embed-challenged");
    fetchSpy.mockRestore();
  });

  it("does not hand off on asset-html paths without document navigation", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html>403 asset</html>", {
        status: 403,
        headers: { "content-type": "text/html" },
      })
    );
    const res = await GET(
      makeProxyRequest(token, "embed/asset-html/app.js", {
        ua: IPHONE_UA,
        accept: "*/*",
      }),
      {
        params: Promise.resolve({
          token,
          path: ["embed", "asset-html", "app.js"],
        }),
      }
    );
    expect(res.status).toBe(403);
    expect(await res.text()).not.toContain("streamly:embed-challenged");
    fetchSpy.mockRestore();
  });

  it("ignores attacker-controlled proxy paths for handoff destinations", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html>403</html>", {
        status: 403,
        headers: { "content-type": "text/html; charset=utf-8" },
      })
    );
    const res = await GET(
      makeProxyRequest(token, "embed/movie/evil-hostile-path", {
        ua: IPHONE_UA,
        ...IFRAME_NAV,
      }),
      {
        params: Promise.resolve({
          token,
          path: ["embed", "movie", "evil-hostile-path"],
        }),
      }
    );
    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).not.toContain("evil-hostile-path");
    expect(body).not.toContain("location.replace");
    fetchSpy.mockRestore();
  });

  it("hands off when Cloudflare marks the response cf-mitigated: challenge", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html><body>cf</body></html>", {
        status: 503,
        headers: {
          "content-type": "text/html",
          "cf-mitigated": "challenge",
        },
      })
    );

    const res = await GET(
      makeProxyRequest(token, "embed/movie/550", {
        ua: DESKTOP_UA,
        ...IFRAME_NAV,
      }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).toContain("streamly:embed-challenged");
    expect(body).not.toContain("embed.example.test");
    fetchSpy.mockRestore();
  });

  it("returns 502 when the token has no signed direct URL for handoff", async () => {
    const bare = createEmbedProxyToken({ userId: "user-1", sourceId: "src-1" });
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValue(
      new Response("<html>403</html>", {
        status: 403,
        headers: { "content-type": "text/html" },
      })
    );
    const res = await GET(
      makeProxyRequest(bare, "embed/movie/550", {
        ua: IPHONE_UA,
        ...IFRAME_NAV,
      }),
      { params: Promise.resolve({ token: bare, path: ["embed", "movie", "550"] }) }
    );
    expect(res.status).toBe(502);
    fetchSpy.mockRestore();
  });

  it("proxies and rewrites HTML for a granted user", async () => {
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
      makeProxyRequest(token, "embed/movie/550", { ua: IPHONE_UA }),
      { params: Promise.resolve({ token, path: ["embed", "movie", "550"] }) }
    );

    expect(res.status).toBe(200);
    const body = await res.text();
    expect(body).not.toContain("embed.example.test");
    expect(body).toContain(`/api/sources/embed-proxy/${token}/_next/app.js`);
    expect(res.headers.getSetCookie?.() ?? []).toEqual([]);
    const forwardedHeaders = fetchSpy.mock.calls[0]?.[1]?.headers as Headers;
    expect(forwardedHeaders.get("cookie") || "").toBe("");
    fetchSpy.mockRestore();
  });
});

describe("client embed proxy selection and embedTest persistence", () => {
  it("selects proxySrc for non-Brave Safari when proxy is available", () => {
    expect(
      selectEmbedFrameSrc({
        directSrc: "https://embed.example.test/embed/movie/550",
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "default",
      })
    ).toEqual({
      src: "/api/sources/embed-proxy/tok/embed/movie/550",
      usingProxy: true,
    });
  });

  it("resolves same-origin and dedicated-host proxy URLs in embedOriginFromUrl", () => {
    expect(
      embedOriginFromUrl(
        "/api/sources/embed-proxy/tok/embed/movie/550",
        "https://iptvwebplayer.org"
      )
    ).toBe("https://iptvwebplayer.org");
    expect(
      embedOriginFromUrl(
        "https://embed.iptvwebplayer.org/api/sources/embed-proxy/tok/embed/movie/550"
      )
    ).toBe("https://embed.iptvwebplayer.org");
  });
});