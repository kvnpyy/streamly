import { parseHttpsUrlOnly } from "@/lib/safe-https-url";

/**
 * Expired-subscription provider CTA defaults (empty until configured in Admin).
 * Empty url hides the external button; overlay still shows renew copy + Check again.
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
  ctaHeadline: "",
  buttonLabel: "",
  url: "",
  buttonBadge: "",
};

export type ResolvedIptvSubscriptionExpiredCta = {
  ctaHeadline: string;
  /** Optional subtext under the headline (admin-configured). */
  ctaSubtext?: string | null;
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
  const normalized = parseHttpsUrlOnly(config.url);
  if (!normalized) return null;

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    return null;
  }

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
