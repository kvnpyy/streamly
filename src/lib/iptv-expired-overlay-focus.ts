export const IPTV_EXPIRED_CTA_FOCUS_ATTR = "data-iptv-expired-cta";

export function focusIptvExpiredSubscriptionCta(root?: ParentNode): boolean {
  if (typeof document === "undefined") return false;
  const scope = root ?? document;
  const el = scope.querySelector<HTMLElement>(`[${IPTV_EXPIRED_CTA_FOCUS_ATTR}]`);
  if (!el) return false;
  el.focus({ preventScroll: true });
  return document.activeElement === el;
}