import {
  type IptvPlaylistCredentials,
  normalizePlainM3uPlaylistUrl,
  normalizeXtreamPlaylistCredentials,
} from "@/lib/iptv-provider-creds";
import {
  tryParseM3uPortalUrl,
  tryParsePlainM3uPlaylistUrl,
} from "@/lib/provider-account-label";
import { normalizeServer } from "@/lib/utils";

export type ProviderCredsConnectMode = "xtream" | "m3u";

export const M3U_PORTAL_URL_PARSE_ERROR =
  "Enter a valid http(s) M3U playlist URL.";

export type ResolvedProviderCreds = IptvPlaylistCredentials;

export function resolveProviderCredsInput(input: {
  mode: ProviderCredsConnectMode;
  server: string;
  username: string;
  password: string;
  m3uUrl: string;
  /** When false, password may be omitted (edit flows). */
  requirePassword?: boolean;
}): { ok: true; creds: ResolvedProviderCreds } | { ok: false; error: string } {
  const requirePassword = input.requirePassword !== false;

  if (input.mode === "m3u") {
    const portal = tryParseM3uPortalUrl(input.m3uUrl);
    if (portal) {
      return {
        ok: true,
        creds: normalizeXtreamPlaylistCredentials(portal),
      };
    }
    const plain = tryParsePlainM3uPlaylistUrl(input.m3uUrl);
    if (plain) {
    const playlistUrl = normalizePlainM3uPlaylistUrl(plain.playlistUrl);
    return {
      ok: true,
      creds: {
        kind: "plain-m3u",
        server: "",
        username: "",
        password: "",
        playlistUrl,
      },
    };
    }
    return { ok: false, error: M3U_PORTAL_URL_PARSE_ERROR };
  }

  const server = normalizeServer(input.server);
  const username = input.username.trim();
  const password = input.password;

  if (!server) {
    return { ok: false, error: "Server URL is required." };
  }
  if (!username) {
    return { ok: false, error: "Username is required." };
  }
  if (requirePassword && !password) {
    return { ok: false, error: "Username and password are required." };
  }

  return {
    ok: true,
    creds: normalizeXtreamPlaylistCredentials({ server, username, password }),
  };
}