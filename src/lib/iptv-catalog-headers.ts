import { iptvPlaylistRequestHeaders } from "@/lib/iptv-provider-creds";
import type { XtreamCredentials } from "@/lib/xtream-types";

export function iptvCatalogHeaders(
  creds: XtreamCredentials
): Record<string, string> {
  return iptvPlaylistRequestHeaders(creds);
}