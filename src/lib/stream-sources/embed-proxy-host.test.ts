import { afterEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { maybeBlockEmbedProxyHostRequest } from "@/lib/stream-sources/embed-proxy-host-guard";

describe("embed proxy dedicated host", () => {
  const prev = process.env.EMBED_PROXY_ORIGIN;

  afterEach(() => {
    if (prev === undefined) delete process.env.EMBED_PROXY_ORIGIN;
    else process.env.EMBED_PROXY_ORIGIN = prev;
    vi.unstubAllEnvs();
  });

  it("returns 404 for non-proxy paths on the embed host", () => {
    vi.stubEnv("EMBED_PROXY_ORIGIN", "https://embed.iptvwebplayer.org");
    vi.stubEnv("STREAMLY_PUBLIC_ORIGIN", "https://iptvwebplayer.org");
    const req = new NextRequest("https://embed.iptvwebplayer.org/app", {
      headers: { host: "embed.iptvwebplayer.org" },
    });
    const res = maybeBlockEmbedProxyHostRequest(req);
    expect(res?.status).toBe(404);
  });

  it("allows embed proxy API paths and sets frame-ancestors", () => {
    vi.stubEnv("EMBED_PROXY_ORIGIN", "https://embed.iptvwebplayer.org");
    vi.stubEnv("STREAMLY_PUBLIC_ORIGIN", "https://iptvwebplayer.org");
    const req = new NextRequest(
      "https://embed.iptvwebplayer.org/api/sources/embed-proxy/tok/embed/movie/1",
      { headers: { host: "embed.iptvwebplayer.org" } }
    );
    const res = maybeBlockEmbedProxyHostRequest(req);
    expect(res?.status).not.toBe(404);
    expect(res?.headers.get("content-security-policy")).toContain(
      "frame-ancestors https://iptvwebplayer.org"
    );
    expect(res?.headers.get("x-frame-options")).toBeNull();
  });

  it("ignores requests on the main app host", () => {
    vi.stubEnv("EMBED_PROXY_ORIGIN", "https://embed.iptvwebplayer.org");
    const req = new NextRequest("https://iptvwebplayer.org/login", {
      headers: { host: "iptvwebplayer.org" },
    });
    expect(maybeBlockEmbedProxyHostRequest(req)).toBeNull();
  });
});