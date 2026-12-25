import { describe, expect, it } from "vitest";
import {
  IPTV_SUBSCRIPTION_EXPIRED_CTA,
  resolveIptvSubscriptionExpiredCta,
} from "@/lib/iptv-subscription-partner-offer";

describe("resolveIptvSubscriptionExpiredCta", () => {
  it("resolves shipped CTA config with badge visible", () => {
    const cta = resolveIptvSubscriptionExpiredCta();
    expect(cta).not.toBeNull();
    expect(cta?.url).toBe(new URL(IPTV_SUBSCRIPTION_EXPIRED_CTA.url).href);
    expect(cta?.buttonBadge).toBe("24h free trial");
    const host = new URL(IPTV_SUBSCRIPTION_EXPIRED_CTA.url).hostname.toLowerCase();
    const onSite =
      host === "iptvwebplayer.org" || host === "www.iptvwebplayer.org";
    expect(cta?.showSponsored).toBe(!onSite);
  });

  it("hides badge when buttonBadge is empty", () => {
    const cta = resolveIptvSubscriptionExpiredCta({
      ...IPTV_SUBSCRIPTION_EXPIRED_CTA,
      buttonBadge: "",
    });
    expect(cta?.buttonBadge).toBeNull();
  });

  it("returns null for non-https URLs", () => {
    expect(
      resolveIptvSubscriptionExpiredCta({
        ...IPTV_SUBSCRIPTION_EXPIRED_CTA,
        url: "http://example.com/",
      })
    ).toBeNull();
  });

  it("shows Sponsored for external https links", () => {
    const cta = resolveIptvSubscriptionExpiredCta({
      ctaHeadline: "Example headline for tests",
      buttonLabel: "Open example",
      url: "https://example.com/signup",
      buttonBadge: "",
    });
    expect(cta?.showSponsored).toBe(true);
  });
});