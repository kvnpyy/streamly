import { describe, expect, it } from "vitest";
import {
  isProviderSubscriptionExpired,
  subscriptionExpiredHeadline,
  supportsXtreamAccountApi,
} from "@/lib/iptv-subscription-expired";
import type { UserInfo } from "@/lib/xtream-types";

function ui(partial: Partial<UserInfo> & Pick<UserInfo, "auth" | "status">): UserInfo {
  return {
    username: "u",
    password: "p",
    ...partial,
  };
}

describe("isProviderSubscriptionExpired", () => {
  it("flags explicit Expired status with auth=1", () => {
    expect(
      isProviderSubscriptionExpired(ui({ auth: 1, status: "Expired" }))
    ).toBe(true);
    expect(
      isProviderSubscriptionExpired(ui({ auth: 1, status: "EXPIRED" }))
    ).toBe(true);
    expect(
      isProviderSubscriptionExpired(ui({ auth: 1, status: " expired " }))
    ).toBe(true);
  });

  it("does not block active accounts", () => {
    expect(
      isProviderSubscriptionExpired(ui({ auth: 1, status: "Active" }))
    ).toBe(false);
  });

  it("does not block on past exp_date when status is Active", () => {
    expect(
      isProviderSubscriptionExpired(
        ui({ auth: 1, status: "Active", exp_date: "1000" })
      )
    ).toBe(false);
  });

  it("ignores auth=0 (login rejected)", () => {
    expect(
      isProviderSubscriptionExpired(ui({ auth: 0, status: "Expired" }))
    ).toBe(false);
  });

  it("uses fallback headline when exp_date missing or invalid", () => {
    expect(
      subscriptionExpiredHeadline(undefined)
    ).toBe("Your IPTV subscription has expired");
    expect(subscriptionExpiredHeadline("")).toBe(
      "Your IPTV subscription has expired"
    );
    expect(subscriptionExpiredHeadline("not-a-date")).toBe(
      "Your IPTV subscription has expired"
    );
  });

  it("formats exp_date in local date when valid", () => {
    const ts = 1_700_000_000;
    const headline = subscriptionExpiredHeadline(String(ts));
    expect(headline).toMatch(/^Your IPTV subscription expired on /);
    expect(headline).not.toBe("Your IPTV subscription has expired");
  });

  it("accepts numeric exp_date", () => {
    const headline = subscriptionExpiredHeadline(1_700_000_000);
    expect(headline).toContain("expired on");
  });
});

describe("supportsXtreamAccountApi", () => {
  it("skips static m3u playlist URLs", () => {
    expect(supportsXtreamAccountApi("https://host/live/playlist.m3u")).toBe(
      false
    );
    expect(supportsXtreamAccountApi("https://host/streams.m3u8")).toBe(false);
  });

  it("allows normal panel base URLs", () => {
    expect(supportsXtreamAccountApi("https://panel.example")).toBe(true);
    expect(supportsXtreamAccountApi("https://host/get.php?x=1")).toBe(true);
  });
});