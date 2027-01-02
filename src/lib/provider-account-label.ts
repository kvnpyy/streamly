import {
  type IptvPlaylistCredentials,
  providerLabelFromIptvCreds,
} from "@/lib/iptv-provider-creds";

/** Short label for a saved playlist row (Settings + provider POST). */
export function providerLabelFromCreds(creds: IptvPlaylistCredentials): string {
  return providerLabelFromIptvCreds(creds);
}

/** Parse `get.php?username=…&password=…` style M3U portal URLs into Xtream creds. */
export function tryParseM3uPortalUrl(input: string): {
  server: string;
  username: string;
  password: string;
} | null {
  try {
    const u = new URL(input.trim());
    const username = u.searchParams.get("username");
    const password = u.searchParams.get("password");
    if (username !== null && password !== null) {
      return {
        server: `${u.protocol}//${u.host}`,
        username,
        password,
      };
    }
  } catch {
    /* fallthrough */
  }
  return null;
}

/** Accept any http(s) URL that is not an Xtream portal link (no username+password params). */
export function tryParsePlainM3uPlaylistUrl(input: string): {
  playlistUrl: string;
} | null {
  const trimmed = input.trim();
  if (!trimmed) return null;
  try {
    const u = new URL(trimmed);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    const username = u.searchParams.get("username");
    const password = u.searchParams.get("password");
    if (username !== null && password !== null) return null;
    return { playlistUrl: u.toString() };
  } catch {
    return null;
  }
}