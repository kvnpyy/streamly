import type { XtreamCredentials } from "@/lib/xtream-types";
import { normalizeServer } from "@/lib/utils";

export function iptvClientHeaders(
  creds: XtreamCredentials
): Record<string, string> {
  return {
    "x-iptv-server": normalizeServer(creds.server),
    "x-iptv-username": creds.username.trim(),
    "x-iptv-password": creds.password,
  };
}