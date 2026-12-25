/**
 * Optional sponsored partner offer below the expired-subscription actions.
 * Ships empty — set `text`, `buttonLabel`, and `url` together to enable.
 */
export type IptvSubscriptionPartnerOfferConfig = {
  text: string;
  buttonLabel: string;
  url: string;
};

/** Shipped empty — edit these three fields together to enable the slot. */
export const IPTV_SUBSCRIPTION_PARTNER_OFFER: IptvSubscriptionPartnerOfferConfig = {
  text: "",
  buttonLabel: "",
  url: "",
};

export type ResolvedIptvSubscriptionPartnerOffer = {
  text: string;
  buttonLabel: string;
  url: string;
};

export function resolveIptvSubscriptionPartnerOffer(
  config: IptvSubscriptionPartnerOfferConfig = IPTV_SUBSCRIPTION_PARTNER_OFFER
): ResolvedIptvSubscriptionPartnerOffer | null {
  const url = config.url.trim();
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;

  const text = config.text.trim();
  const buttonLabel = config.buttonLabel.trim();
  if (!text || !buttonLabel) return null;

  return { text, buttonLabel, url: parsed.href };
}