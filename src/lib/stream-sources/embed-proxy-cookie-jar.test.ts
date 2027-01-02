import { describe, expect, it } from "vitest";
import {
  absorbUpstreamSetCookies,
  clearEmbedProxyCookieJars,
  getEmbedProxyJarClientVisibleCookies,
  getEmbedProxyJarCookieHeader,
  mergeJarFromClientCookieString,
  parseSetCookiePair,
} from "@/lib/stream-sources/embed-proxy-cookie-jar";

describe("embed-proxy cookie jar", () => {
  it("absorbs upstream Set-Cookie and rebuilds a Cookie header", () => {
    clearEmbedProxyCookieJars();
    absorbUpstreamSetCookies("tok-a", [
      "gate=1; Path=/; HttpOnly; SameSite=Lax",
      "sid=abc; Path=/embed; Secure",
    ]);
    expect(getEmbedProxyJarCookieHeader("tok-a")).toBe("gate=1; sid=abc");
    expect(getEmbedProxyJarCookieHeader("tok-b")).toBe("");
  });

  it("merges document.cookie sync without leaking across tokens", () => {
    clearEmbedProxyCookieJars();
    mergeJarFromClientCookieString("tok-a", "gate=1; theme=dark");
    mergeJarFromClientCookieString("tok-b", "gate=9");
    expect(getEmbedProxyJarCookieHeader("tok-a")).toBe("gate=1; theme=dark");
    expect(getEmbedProxyJarCookieHeader("tok-b")).toBe("gate=9");
  });

  it("honors Max-Age=0 removals", () => {
    clearEmbedProxyCookieJars();
    absorbUpstreamSetCookies("tok-a", ["gate=1; Path=/"]);
    absorbUpstreamSetCookies("tok-a", ["gate=; Path=/; Max-Age=0"]);
    expect(getEmbedProxyJarCookieHeader("tok-a")).toBe("");
    expect(parseSetCookiePair("a=; Max-Age=0")?.remove).toBe(true);
  });

  it("keeps HttpOnly cookies server-side but exposes other cookies to the document shim", () => {
    clearEmbedProxyCookieJars();
    absorbUpstreamSetCookies("tok-a", [
      "gate=1; Path=/; HttpOnly; SameSite=Lax",
      "theme=dark; Path=/",
    ]);
    expect(getEmbedProxyJarCookieHeader("tok-a")).toBe("gate=1; theme=dark");
    expect(getEmbedProxyJarClientVisibleCookies("tok-a")).toEqual({ theme: "dark" });
    expect(parseSetCookiePair("x=1; HttpOnly")?.httpOnly).toBe(true);
  });
});