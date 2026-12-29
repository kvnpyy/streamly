import { __resetDbCacheForTests, getDb } from "@/db";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  EXPIRED_CTA_DEFAULT_BUTTON_LABEL,
  EXPIRED_CTA_DEFAULT_HEADLINE,
} from "@/lib/expired-cta-admin-defaults";
import {
  getSiteAnnouncement,
  getSiteExpiredCtaDbConfig,
  loadResolvedExpiredCtaFromDb,
  setSiteSettingJson,
  SITE_SETTING_ANNOUNCEMENT,
  SITE_SETTING_EXPIRED_CTA,
  validateAnnouncementPayload,
  validateExpiredCtaPayload,
  parseHttpsUrlOnly,
} from "@/lib/site-settings";

let dbPath = "";

beforeEach(() => {
  __resetDbCacheForTests();
  dbPath = path.join(
    os.tmpdir(),
    `streamly-site-settings-${Date.now()}-${Math.random()}.db`
  );
  process.env.DATABASE_URL = `file:${dbPath}`;
});

afterEach(() => {
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe("site-settings", () => {
  it("persists announcement toggle", async () => {
    await setSiteSettingJson(SITE_SETTING_ANNOUNCEMENT, {
      enabled: true,
      message: "Maintenance window",
      severity: "warning",
    });
    const a = await getSiteAnnouncement();
    expect(a.enabled).toBe(true);
    expect(a.message).toBe("Maintenance window");
    expect(a.severity).toBe("warning");
  });

  it("rejects non-https CTA URLs", () => {
    expect(parseHttpsUrlOnly("http://evil.com")).toBeNull();
    expect(parseHttpsUrlOnly("javascript:alert(1)")).toBeNull();
    const upgraded = validateExpiredCtaPayload({
      enabled: true,
      ctaHeadline: "Hi",
      buttonLabel: "Go",
      url: "http://example.com",
      buttonBadge: "",
      ctaSubtext: "",
    });
    expect(upgraded.ok).toBe(true);
    const bad = validateExpiredCtaPayload({
      enabled: true,
      ctaHeadline: "Hi",
      buttonLabel: "Go",
      url: "not a valid url",
      buttonBadge: "",
      ctaSubtext: "",
    });
    expect(bad.ok).toBe(false);
  });

  it("fills headline and button defaults when enabled with only https URL", () => {
    const good = validateExpiredCtaPayload({
      enabled: true,
      ctaHeadline: "",
      buttonLabel: "",
      url: "https://example.com/offer",
      buttonBadge: "",
      ctaSubtext: "",
    });
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.value.ctaHeadline).toBe(EXPIRED_CTA_DEFAULT_HEADLINE);
      expect(good.value.buttonLabel).toBe(EXPIRED_CTA_DEFAULT_BUTTON_LABEL);
    }
  });

  it("accepts smart-quoted https URLs", () => {
    const good = validateExpiredCtaPayload({
      enabled: true,
      ctaHeadline: "Hi",
      buttonLabel: "Go",
      url: "\u201chttps://example.com/x\u201d",
      buttonBadge: "",
      ctaSubtext: "",
    });
    expect(good.ok).toBe(true);
  });

  it("accepts bare-host admin URLs after coercion", () => {
    const good = validateExpiredCtaPayload({
      enabled: true,
      ctaHeadline: "Headline",
      ctaSubtext: "",
      buttonLabel: "Click",
      url: "iptvwebplayer.org/providers",
      buttonBadge: "",
    });
    expect(good.ok).toBe(true);
    if (good.ok) {
      expect(good.value.url).toMatch(/^https:\/\//);
    }
  });

  it("stores CTA and resolves when enabled", async () => {
    const good = validateExpiredCtaPayload({
      enabled: true,
      ctaHeadline: "Headline",
      ctaSubtext: "Sub",
      buttonLabel: "Click",
      url: "https://example.com/path",
      buttonBadge: "Partner",
    });
    expect(good.ok).toBe(true);
    if (!good.ok) return;
    await setSiteSettingJson(SITE_SETTING_EXPIRED_CTA, good.value);
    const cfg = await getSiteExpiredCtaDbConfig();
    expect(cfg.enabled).toBe(true);
    const resolved = await loadResolvedExpiredCtaFromDb();
    expect(resolved?.url).toBe("https://example.com/path");
    expect(resolved?.ctaSubtext).toBe("Sub");
  });

  it("returns null resolved CTA when disabled", async () => {
    await getDb();
    expect(await loadResolvedExpiredCtaFromDb()).toBeNull();
  });

  it("validates announcement requires message when enabled", () => {
    const r = validateAnnouncementPayload({ enabled: true, message: "  ", severity: "info" });
    expect(r.ok).toBe(false);
  });
});