import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  IPTV_SUBSCRIPTION_EXPIRED_CTA,
  resolveIptvSubscriptionExpiredCta,
} from "@/lib/iptv-subscription-partner-offer";

function sourceFilesUnder(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      sourceFilesUnder(full, out);
    } else if (
      /\.(ts|tsx|js|jsx|mjs|cjs|md)$/.test(name) &&
      !/\.test\.(ts|tsx)$/.test(name)
    ) {
      out.push(full);
    }
  }
  return out;
}

const AFFILIATE_PATTERN = /mybunny|ekq37yun/i;

describe("resolveIptvSubscriptionExpiredCta", () => {
  it("hides the shipped provider CTA until Admin configures one", () => {
    expect(IPTV_SUBSCRIPTION_EXPIRED_CTA.url).toBe("");
    expect(resolveIptvSubscriptionExpiredCta()).toBeNull();
    expect(JSON.stringify(IPTV_SUBSCRIPTION_EXPIRED_CTA)).not.toMatch(
      AFFILIATE_PATTERN
    );
  });

  it("repo source has no hardcoded mybunny affiliate strings", () => {
    const root = path.join(process.cwd(), "src");
    const offenders = sourceFilesUnder(root).filter((file) =>
      AFFILIATE_PATTERN.test(readFileSync(file, "utf8"))
    );
    expect(offenders).toEqual([]);
  });

  it("hides badge when buttonBadge is empty", () => {
    const cta = resolveIptvSubscriptionExpiredCta({
      ctaHeadline: "Headline",
      buttonLabel: "Open",
      url: "https://iptvwebplayer.org/",
      buttonBadge: "",
    });
    expect(cta?.buttonBadge).toBeNull();
  });

  it("returns null for non-https URLs", () => {
    expect(
      resolveIptvSubscriptionExpiredCta({
        ctaHeadline: "Headline",
        buttonLabel: "Open",
        url: "http://example.com/",
        buttonBadge: "",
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

  it("marks iptvwebplayer.org links as on-site", () => {
    const cta = resolveIptvSubscriptionExpiredCta({
      ctaHeadline: "On site",
      buttonLabel: "Home",
      url: "https://iptvwebplayer.org/",
      buttonBadge: "badge",
    });
    expect(cta?.showSponsored).toBe(false);
  });
});