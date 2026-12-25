import type { UserInfo } from "@/lib/xtream-types";
import { formatDate, safeLower } from "@/lib/utils";

/** Xtream panels can authenticate expired lines (auth=1) while status says Expired. */
export function isProviderSubscriptionExpired(
  userInfo: UserInfo | null | undefined
): boolean {
  if (!userInfo || userInfo.auth !== 1) return false;
  const status = safeLower(userInfo.status).trim();
  return status === "expired";
}

export function subscriptionExpiredHeadline(
  expDate: string | number | null | undefined
): string {
  const local = formatDate(expDate ?? undefined);
  if (local) {
    return `Your IPTV subscription expired on ${local}`;
  }
  return "Your IPTV subscription has expired";
}

export const SUBSCRIPTION_EXPIRED_RENEW_LINE =
  "Renew your subscription with your IPTV provider to keep watching.";

/** Skip account API when the saved server is a static playlist file, not a panel base URL. */
export function supportsXtreamAccountApi(server: string): boolean {
  try {
    const path = new URL(server.trim()).pathname.toLowerCase();
    if (path.endsWith(".m3u") || path.endsWith(".m3u8")) return false;
    return true;
  } catch {
    return false;
  }
}