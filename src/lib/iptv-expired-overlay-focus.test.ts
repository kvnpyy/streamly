import { describe, expect, it, vi } from "vitest";
import {
  focusIptvExpiredSubscriptionCta,
  IPTV_EXPIRED_CTA_FOCUS_ATTR,
} from "@/lib/iptv-expired-overlay-focus";

describe("iptv expired overlay focus", () => {
  it("uses a stable CTA focus attribute for the overlay link", () => {
    expect(IPTV_EXPIRED_CTA_FOCUS_ATTR).toBe("data-iptv-expired-cta");
  });

  it("focuses the CTA link inside a root", () => {
    const link = { focus: vi.fn(), preventScroll: true } as unknown as HTMLElement;
    const root = {
      querySelector: vi.fn(() => link),
    } as unknown as ParentNode;
    vi.stubGlobal("document", { activeElement: link });
    expect(focusIptvExpiredSubscriptionCta(root)).toBe(true);
    expect(link.focus).toHaveBeenCalledWith({ preventScroll: true });
    vi.unstubAllGlobals();
  });

  it("returns false when the CTA is missing", () => {
    const root = {
      querySelector: vi.fn(() => null),
    } as unknown as ParentNode;
    vi.stubGlobal("document", { activeElement: null });
    expect(focusIptvExpiredSubscriptionCta(root)).toBe(false);
    vi.unstubAllGlobals();
  });
});