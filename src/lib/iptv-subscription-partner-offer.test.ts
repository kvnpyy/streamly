import { describe, expect, it } from "vitest";
import {
  IPTV_SUBSCRIPTION_PARTNER_OFFER,
  resolveIptvSubscriptionPartnerOffer,
} from "@/lib/iptv-subscription-partner-offer";

describe("resolveIptvSubscriptionPartnerOffer", () => {
  it("returns null when shipped empty (UI shows no partner slot)", () => {
    expect(resolveIptvSubscriptionPartnerOffer()).toBeNull();
    expect(resolveIptvSubscriptionPartnerOffer(IPTV_SUBSCRIPTION_PARTNER_OFFER)).toBeNull();
    expect(
      resolveIptvSubscriptionPartnerOffer({
        text: "",
        buttonLabel: "",
        url: "",
      })
    ).toBeNull();
  });

  it("returns offer when https URL and copy are set", () => {
    const offer = resolveIptvSubscriptionPartnerOffer({
      text: "Example partner copy for tests only.",
      buttonLabel: "Open example",
      url: "https://example.com/partner-signup",
    });
    expect(offer).toEqual({
      text: "Example partner copy for tests only.",
      buttonLabel: "Open example",
      url: "https://example.com/partner-signup",
    });
  });

  it("returns null for non-https URLs (UI shows no partner slot)", () => {
    expect(
      resolveIptvSubscriptionPartnerOffer({
        text: "Example partner copy for tests only.",
        buttonLabel: "Open example",
        url: "http://example.com/insecure",
      })
    ).toBeNull();
  });

  it("returns null when URL is set but text or label missing", () => {
    expect(
      resolveIptvSubscriptionPartnerOffer({
        text: "",
        buttonLabel: "Open example",
        url: "https://example.com/",
      })
    ).toBeNull();
  });
});