import { describe, expect, it } from "vitest";
import {
  IPTV_SUBSCRIPTION_EXPIRED_CTA,
  resolveIptvSubscriptionExpiredCta,
} from "@/lib/iptv-subscription-partner-offer";

describe("resolveIptvSubscriptionExpiredCta", () => {
  it("resolves shipped homepage CTA with badge visible", () => {
    const cta = resolveIptvSubscriptionExpiredCta();
    expect(cta).not.toBeNull();
    expect(cta?.url).toBe("https://iptvwebplayer.org/");
    expect(cta?.buttonBadge).toBe("24h free trial");
    expect(cta?.showSponsored).toBe(false);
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