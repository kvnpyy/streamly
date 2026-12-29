import "server-only";

import { getDb } from "@/db";
import { siteSettings } from "@/db/schema";
import {
  type IptvSubscriptionExpiredCtaConfig,
  resolveIptvSubscriptionExpiredCta,
  type ResolvedIptvSubscriptionExpiredCta,
} from "@/lib/iptv-subscription-partner-offer";
import {
  EXPIRED_CTA_DEFAULT_BUTTON_LABEL,
  EXPIRED_CTA_DEFAULT_HEADLINE,
} from "@/lib/expired-cta-admin-defaults";
import {
  parseAdminHttpsUrl,
  parseHttpsUrlOnly,
  sanitizeAdminHttpsUrlInput,
} from "@/lib/safe-https-url";
import { eq } from "drizzle-orm";

export const SITE_SETTING_ANNOUNCEMENT = "announcement";
export const SITE_SETTING_EXPIRED_CTA = "expired_cta";

export type SiteAnnouncementSeverity = "info" | "warning";

export type SiteAnnouncementConfig = {
  enabled: boolean;
  message: string;
  severity: SiteAnnouncementSeverity;
};

export type SiteExpiredCtaDbConfig = IptvSubscriptionExpiredCtaConfig & {
  enabled: boolean;
  /** Optional line under the headline on the expired overlay. */
  ctaSubtext: string;
};

const EMPTY_ANNOUNCEMENT: SiteAnnouncementConfig = {
  enabled: false,
  message: "",
  severity: "info",
};

const EMPTY_EXPIRED_CTA: SiteExpiredCtaDbConfig = {
  enabled: false,
  ctaHeadline: "",
  ctaSubtext: "",
  buttonLabel: "",
  url: "",
  buttonBadge: "",
};

export async function getSiteSettingJson<T>(
  key: string,
  fallback: T
): Promise<T> {
  const rows = await getDb()
    .select({ valueJson: siteSettings.valueJson })
    .from(siteSettings)
    .where(eq(siteSettings.key, key))
    .limit(1);
  const raw = rows[0]?.valueJson;
  if (!raw) return fallback;
  try {
    return { ...fallback, ...(JSON.parse(raw) as T) };
  } catch {
    return fallback;
  }
}

export async function setSiteSettingJson(
  key: string,
  value: unknown
): Promise<void> {
  const now = new Date();
  const valueJson = JSON.stringify(value);
  await getDb()
    .insert(siteSettings)
    .values({ key, valueJson, updatedAt: now })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: { valueJson, updatedAt: now },
    });
}

export async function getSiteAnnouncement(): Promise<SiteAnnouncementConfig> {
  const row = await getSiteSettingJson(
    SITE_SETTING_ANNOUNCEMENT,
    EMPTY_ANNOUNCEMENT
  );
  return {
    enabled: Boolean(row.enabled),
    message: String(row.message ?? "").trim(),
    severity: row.severity === "warning" ? "warning" : "info",
  };
}

export async function getSiteExpiredCtaDbConfig(): Promise<SiteExpiredCtaDbConfig> {
  const row = await getSiteSettingJson(
    SITE_SETTING_EXPIRED_CTA,
    EMPTY_EXPIRED_CTA
  );
  return {
    enabled: Boolean(row.enabled),
    ctaHeadline: String(row.ctaHeadline ?? ""),
    ctaSubtext: String(row.ctaSubtext ?? ""),
    buttonLabel: String(row.buttonLabel ?? ""),
    url: String(row.url ?? ""),
    buttonBadge: String(row.buttonBadge ?? ""),
  };
}

export async function getPublicSiteAnnouncement(): Promise<SiteAnnouncementConfig | null> {
  const a = await getSiteAnnouncement();
  if (!a.enabled || !a.message) return null;
  return a;
}

export async function loadResolvedExpiredCtaFromDb(): Promise<ResolvedIptvSubscriptionExpiredCta | null> {
  const cfg = await getSiteExpiredCtaDbConfig();
  if (!cfg.enabled) return null;
  const resolved = resolveIptvSubscriptionExpiredCta(cfg);
  if (!resolved) return null;
  const subtext = cfg.ctaSubtext.trim();
  return { ...resolved, ctaSubtext: subtext || null };
}

export type ResolvedIptvSubscriptionExpiredCtaWithSubtext =
  ResolvedIptvSubscriptionExpiredCta & { ctaSubtext: string | null };

export { parseHttpsUrlOnly } from "@/lib/safe-https-url";

export function validateExpiredCtaPayload(
  body: unknown
): { ok: true; value: SiteExpiredCtaDbConfig } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid body" };
  }
  const o = body as Record<string, unknown>;
  const enabled = Boolean(o.enabled);
  let ctaHeadline = String(o.ctaHeadline ?? "").trim();
  const ctaSubtext = String(o.ctaSubtext ?? "").trim();
  let buttonLabel = String(o.buttonLabel ?? "").trim();
  const urlStoredRaw = sanitizeAdminHttpsUrlInput(String(o.url ?? ""));
  const buttonBadge = String(o.buttonBadge ?? "").trim();

  if (!enabled) {
    return {
      ok: true,
      value: {
        enabled: false,
        ctaHeadline,
        ctaSubtext,
        buttonLabel,
        url: urlStoredRaw,
        buttonBadge,
      },
    };
  }

  const url = parseAdminHttpsUrl(String(o.url ?? ""));
  if (!url) {
    return { ok: false, error: "CTA URL must be a valid https link" };
  }
  if (!ctaHeadline) ctaHeadline = EXPIRED_CTA_DEFAULT_HEADLINE;
  if (!buttonLabel) buttonLabel = EXPIRED_CTA_DEFAULT_BUTTON_LABEL;

  const resolved = resolveIptvSubscriptionExpiredCta({
    ctaHeadline,
    buttonLabel,
    url,
    buttonBadge,
  });
  if (!resolved) {
    return { ok: false, error: "CTA fields failed validation" };
  }

  return {
    ok: true,
    value: {
      enabled: true,
      ctaHeadline,
      ctaSubtext,
      buttonLabel,
      url,
      buttonBadge,
    },
  };
}

export function validateAnnouncementPayload(
  body: unknown
): { ok: true; value: SiteAnnouncementConfig } | { ok: false; error: string } {
  if (!body || typeof body !== "object") {
    return { ok: false, error: "Invalid body" };
  }
  const o = body as Record<string, unknown>;
  const enabled = Boolean(o.enabled);
  const message = String(o.message ?? "").trim();
  const severity = o.severity === "warning" ? "warning" : "info";
  if (enabled && !message) {
    return { ok: false, error: "Message is required when the banner is enabled" };
  }
  return { ok: true, value: { enabled, message, severity } };
}