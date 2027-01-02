import { afterEach, describe, expect, it, vi } from "vitest";
import {
  __setDnsLookupForTests,
  assertHealthFetchTargetAllowed,
  healthCheckFetch,
  isBlockedResolvedIp,
} from "@/lib/video-providers/ssrf";

describe("provider health ssrf", () => {
  afterEach(() => {
    __setDnsLookupForTests(null);
    vi.unstubAllGlobals();
  });

  it("blocks metadata and link-local IPs", () => {
    expect(isBlockedResolvedIp("169.254.169.254")).toBe(true);
    expect(isBlockedResolvedIp("127.0.0.1")).toBe(true);
    expect(isBlockedResolvedIp("fe80::1")).toBe(true);
  });

  it("rejects dns that resolves to loopback", async () => {
    __setDnsLookupForTests(async () => [{ address: "127.0.0.1" }]);
    await expect(
      assertHealthFetchTargetAllowed(new URL("https://evil.example/"), [])
    ).rejects.toThrow("blocked_dns");
  });

  it("allows allowlisted host even when dns is private", async () => {
    __setDnsLookupForTests(async () => [{ address: "10.0.0.5" }]);
    await expect(
      assertHealthFetchTargetAllowed(
        new URL("http://media.example.internal/hls/1.m3u8"),
        ["media.example.internal"]
      )
    ).resolves.toBeUndefined();
  });

  it("re-validates redirect targets", async () => {
    __setDnsLookupForTests(async () => [{ address: "203.0.113.10" }]);
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue(
        new Response("", {
          status: 302,
          headers: { Location: "http://127.0.0.1/" },
        })
      )
    );
    await expect(
      healthCheckFetch("https://safe.example/a", { method: "HEAD" }, [])
    ).rejects.toThrow();
  });
});