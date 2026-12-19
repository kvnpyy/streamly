import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
import { clearManifestCache } from "@/lib/stream-manifest-cache";
import {
  resetUpstreamUnreachableForTests,
  STREAM_UPSTREAM_STATE_HEADER,
  STREAM_UPSTREAM_UNREACHABLE,
  upstreamRecentlyUnreachable,
} from "@/lib/stream-upstream-unreachable";

const fetchWithHeadersTimeout = vi.fn();

vi.mock("@/lib/stream-upstream-headers-timeout", () => ({
  fetchWithHeadersTimeout: (...args: unknown[]) => fetchWithHeadersTimeout(...args),
  streamProxyHeadersTimeoutMs: () => 30_000,
}));

vi.mock("@/auth", () => ({
  auth: async () => ({ user: { id: "test-user" } }),
}));

vi.mock("@/lib/stream-rate-limit", () => ({
  limitStreamProxy: () => ({ ok: true }),
}));

vi.mock("@/lib/runtime-metrics", () => ({
  acquireStreamProxySlot: () => () => {},
  recordStreamProxyBytes: () => {},
}));

vi.mock("@/lib/stream-proxy-slow-log", () => ({
  maybeLogStreamUpstreamSlow: () => {},
}));

vi.mock("@/lib/iptv-api-error-metrics", () => ({
  recordIptvApiError: () => {},
}));

vi.mock("@/lib/cast-metrics", () => ({
  recordCastMetric: () => {},
}));

import { GET, HEAD } from "./route";

let upstreamSuffix = 0;

function upstreamUrl(): string {
  upstreamSuffix += 1;
  return `http://line.fixture.test/live/user/pass/100${upstreamSuffix}.m3u8`;
}
const VIEWER = "203.0.113.50";
const DESKTOP_UA =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

function streamReq(method: "GET" | "HEAD", upstream = upstreamUrl()): NextRequest {
  const q = new URLSearchParams({
    u: upstream,
    type: "hls",
    compat: "mse",
  });
  return new NextRequest(`https://app.fixture.test/api/stream?${q.toString()}`, {
    method,
    headers: {
      "user-agent": DESKTOP_UA,
      "cf-connecting-ip": VIEWER,
    },
  });
}

function okManifestResponse(): Response {
  return new Response("#EXTM3U\n#EXTINF:4.0,\nlive.ts\n", {
    status: 200,
    headers: { "content-type": "application/vnd.apple.mpegurl" },
  });
}

beforeEach(() => {
  vi.stubEnv("STREAM_PROXY_UA_CHECK_DISABLED", "1");
  vi.stubEnv("NODE_ENV", "test");
  resetUpstreamUnreachableForTests();
  clearManifestCache();
  fetchWithHeadersTimeout.mockReset();
});

afterEach(() => {
  resetUpstreamUnreachableForTests();
  vi.unstubAllEnvs();
});

describe("/api/stream HEAD upstream lockout", () => {
  it("does not mark the host unreachable when a speculative HEAD preload fails", async () => {
    const upstream = upstreamUrl();
    let attempts = 0;
    fetchWithHeadersTimeout.mockImplementation(async () => {
      attempts += 1;
      if (attempts <= 3) throw new Error("upstream connect refused");
      return okManifestResponse();
    });

    const headRes = await HEAD(streamReq("HEAD", upstream));
    expect(headRes.status).toBe(502);
    expect(headRes.headers.get(STREAM_UPSTREAM_STATE_HEADER)).toBeNull();
    expect(upstreamRecentlyUnreachable("line.fixture.test", VIEWER)).toBe(false);

    const getRes = await GET(streamReq("GET", upstream));
    expect(fetchWithHeadersTimeout.mock.calls.length).toBeGreaterThan(3);
    expect(getRes.status).toBe(200);
    expect(getRes.headers.get(STREAM_UPSTREAM_STATE_HEADER)).toBeNull();
  });

  it("uses GET (not HEAD) for upstream live manifest preloads", async () => {
    fetchWithHeadersTimeout.mockResolvedValue(okManifestResponse());

    const headRes = await HEAD(streamReq("HEAD"));
    expect(headRes.status).toBe(200);
    expect(fetchWithHeadersTimeout).toHaveBeenCalledTimes(1);
    const init = fetchWithHeadersTimeout.mock.calls[0]?.[1] as RequestInit;
    expect(init.method).toBe("GET");
  });

  it("still applies the cooldown after a real GET playback connect failure", async () => {
    const upstream = upstreamUrl();
    fetchWithHeadersTimeout.mockRejectedValue(new Error("upstream connect refused"));

    const first = await GET(streamReq("GET", upstream));
    expect(first.status).toBe(502);
    expect(first.headers.get(STREAM_UPSTREAM_STATE_HEADER)).toBe(
      STREAM_UPSTREAM_UNREACHABLE
    );
    expect(upstreamRecentlyUnreachable("line.fixture.test", VIEWER)).toBe(true);

    fetchWithHeadersTimeout.mockClear();
    const second = await GET(streamReq("GET", upstream));
    expect(second.status).toBe(502);
    expect(second.headers.get(STREAM_UPSTREAM_STATE_HEADER)).toBe(
      STREAM_UPSTREAM_UNREACHABLE
    );
    expect(fetchWithHeadersTimeout).not.toHaveBeenCalled();
  });
});