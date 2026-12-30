import { afterEach, describe, expect, it, vi } from "vitest";
import {
  gaMeasurementId,
  isGaAllowedHostname,
  trackEvent,
} from "@/lib/analytics";

describe("gaMeasurementId", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("returns null when unset (no hardcoded production id)", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", undefined);
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", undefined);
    expect(gaMeasurementId()).toBeNull();
  });

  it("prefers NEXT_PUBLIC_GA_ID when set", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-PRIMARY");
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "G-LEGACY");
    expect(gaMeasurementId()).toBe("G-PRIMARY");
  });

  it("falls back to legacy NEXT_PUBLIC_GA_MEASUREMENT_ID", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", undefined);
    vi.stubEnv("NEXT_PUBLIC_GA_MEASUREMENT_ID", "G-TEST123");
    expect(gaMeasurementId()).toBe("G-TEST123");
  });

  it("returns null when explicitly disabled", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "");
    expect(gaMeasurementId()).toBeNull();
  });
});

describe("isGaAllowedHostname", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("allows official production hostnames", () => {
    expect(isGaAllowedHostname("iptvwebplayer.org")).toBe(true);
    expect(isGaAllowedHostname("www.iptvwebplayer.org")).toBe(true);
    expect(isGaAllowedHostname("WWW.IPTVWEBPLAYER.ORG")).toBe(true);
  });

  it("rejects third-party and local hostnames", () => {
    expect(isGaAllowedHostname("retesteplay.com")).toBe(false);
    expect(isGaAllowedHostname("localhost")).toBe(false);
    expect(isGaAllowedHostname("127.0.0.1")).toBe(false);
    expect(isGaAllowedHostname("evil-clone.example")).toBe(false);
  });

  it("honors NEXT_PUBLIC_GA_ALLOWED_HOSTS override", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ALLOWED_HOSTS", "staging.example,localhost");
    expect(isGaAllowedHostname("staging.example")).toBe(true);
    expect(isGaAllowedHostname("localhost")).toBe(true);
    expect(isGaAllowedHostname("iptvwebplayer.org")).toBe(false);
  });
});

describe("trackEvent", () => {
  const gtag = vi.fn();

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
    gtag.mockReset();
  });

  function stubWindow(hostname: string) {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-TEST");
    vi.stubGlobal("window", {
      location: { hostname },
      gtag,
    } as unknown as Window & typeof globalThis);
  }

  it("calls gtag on allowed hostnames", () => {
    stubWindow("iptvwebplayer.org");
    trackEvent("stream_started", { kind: "live" });
    expect(gtag).toHaveBeenCalledWith("event", "stream_started", {
      kind: "live",
    });
  });

  it("does not call gtag on disallowed hostnames", () => {
    stubWindow("retesteplay.com");
    trackEvent("playlist_added", { type: "xtream" });
    expect(gtag).not.toHaveBeenCalled();
  });

  it("does not throw when gtag is missing", () => {
    vi.stubEnv("NEXT_PUBLIC_GA_ID", "G-TEST");
    vi.stubGlobal("window", {
      location: { hostname: "iptvwebplayer.org" },
    } as unknown as Window & typeof globalThis);
    expect(() => trackEvent("expired_cta_clicked")).not.toThrow();
  });
});