import "server-only";

import {
  type IptvPlaylistCredentials,
  isPlainM3uPlaylistCredentials,
  syntheticPlainM3uAuthResponse,
} from "@/lib/iptv-provider-creds";
import {
  fetchLiveCatalogFromM3uPlaylist,
  verifyPlainM3uPlaylistUrl,
} from "@/lib/m3u-playlist-catalog";
import { fetchLiveCatalogOnServer } from "@/lib/xtream-server-live-catalog";
import { authenticateXtreamPanel } from "@/lib/xtream-panel-auth";
import type { AuthResponse } from "@/lib/xtream-types";

export async function verifyIptvPlaylistCredentials(
  creds: IptvPlaylistCredentials,
  signal?: AbortSignal
): Promise<{ ok: true; account: AuthResponse } | { ok: false; error: string }> {
  if (isPlainM3uPlaylistCredentials(creds)) {
    const verified = await verifyPlainM3uPlaylistUrl(creds.playlistUrl, signal);
    if (!verified.ok) return verified;
    return {
      ok: true,
      account: syntheticPlainM3uAuthResponse(creds),
    };
  }
  try {
    const account = await authenticateXtreamPanel(creds, signal);
    if (!account?.user_info || account.user_info.auth !== 1) {
      return {
        ok: false,
        error:
          account?.user_info?.message || "Login rejected by IPTV server.",
      };
    }
    return { ok: true, account };
  } catch {
    return {
      ok: false,
      error: "Could not verify credentials with your IPTV server.",
    };
  }
}

export async function fetchLiveCatalogForPlaylist(
  creds: IptvPlaylistCredentials,
  opts?: { signal?: AbortSignal }
) {
  if (isPlainM3uPlaylistCredentials(creds)) {
    return fetchLiveCatalogFromM3uPlaylist(creds.playlistUrl, opts);
  }
  return fetchLiveCatalogOnServer(creds, opts);
}