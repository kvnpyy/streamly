/**
 * Expired-subscription call to action (single config).
 * Edit headline, buttonLabel, url, and optional buttonBadge below.
 */

export type IptvSubscriptionExpiredCtaConfig = {
  /** Punchy line above the main button, e.g. “Don't miss the action”. */
  ctaHeadline: string;
  buttonLabel: string;
  /** Must be https. Homepage default — no third-party affiliate URLs. */
  url: string;
  /** Shown on the button; hidden when empty. */
  buttonBadge: string;
};

export const IPTV_SUBSCRIPTION_EXPIRED_CTA: IptvSubscriptionExpiredCtaConfig = {
  ctaHeadline: "Don't miss the action",
  buttonLabel: "Get back to watching: try a new provider",
  url: "https://mybunny.tv/client/register.php?ref=ekq37yun",
  buttonBadge: "24h free trial",
};

export type ResolvedIptvSubscriptionExpiredCta = {
  ctaHeadline: string;
  buttonLabel: string;
  url: string;
  buttonBadge: string | null;
  showSponsored: boolean;
};

const SITE_HOST = "iptvwebplayer.org";

function isStreamlySiteUrl(parsed: URL): boolean {
  const host = parsed.hostname.toLowerCase();
  return host === SITE_HOST || host === `www.${SITE_HOST}`;
}

export function resolveIptvSubscriptionExpiredCta(
  config: IptvSubscriptionExpiredCtaConfig = IPTV_SUBSCRIPTION_EXPIRED_CTA
): ResolvedIptvSubscriptionExpiredCta | null {
  const url = config.url.trim();
  if (!url) return null;

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== "https:") return null;

  const ctaHeadline = config.ctaHeadline.trim();
  const buttonLabel = config.buttonLabel.trim();
  if (!ctaHeadline || !buttonLabel) return null;

  const badge = config.buttonBadge.trim();

  return {
    ctaHeadline,
    buttonLabel,
    url: parsed.href,
    buttonBadge: badge ? badge : null,
    showSponsored: !isStreamlySiteUrl(parsed),
  };
}

/** @deprecated Use IPTV_SUBSCRIPTION_EXPIRED_CTA */
export const IPTV_SUBSCRIPTION_PARTNER_OFFER = IPTV_SUBSCRIPTION_EXPIRED_CTA;

export function resolveIptvSubscriptionPartnerOffer(
  config: IptvSubscriptionExpiredCtaConfig = IPTV_SUBSCRIPTION_EXPIRED_CTA
): ResolvedIptvSubscriptionExpiredCta | null {
  return resolveIptvSubscriptionExpiredCta(config);
}
