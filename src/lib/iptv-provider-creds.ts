import type { AuthResponse } from "@/lib/xtream-types";
import { normalizeServer } from "@/lib/utils";

export type IptvPlaylistCredentials = {
  /** Omitted or `"xtream"` for portal credentials; `"plain-m3u"` for URL-only playlists. */
  kind?: "xtream" | "plain-m3u";
  server: string;
  username: string;
  password: string;
  playlistUrl?: string;
};

/** Portal (Xtream) credentials; same fields as {@link IptvPlaylistCredentials} without `kind: "plain-m3u"`. */
export type XtreamPlaylistCredentials = IptvPlaylistCredentials;

export type PlainM3uPlaylistCredentials = IptvPlaylistCredentials & {
  kind: "plain-m3u";
  playlistUrl: string;
};

export function isPlainM3uPlaylistCredentials(
  creds: IptvPlaylistCredentials
): creds is PlainM3uPlaylistCredentials {
  return (
    creds.kind === "plain-m3u" &&
    typeof creds.playlistUrl === "string" &&
    creds.playlistUrl.trim().length > 0
  );
}

export function isXtreamPlaylistCredentials(
  creds: IptvPlaylistCredentials
): creds is XtreamPlaylistCredentials {
  return !isPlainM3uPlaylistCredentials(creds);
}

export function asXtreamPlaylistCredentials(
  creds: IptvPlaylistCredentials | null | undefined
): XtreamPlaylistCredentials | null {
  if (!creds || isPlainM3uPlaylistCredentials(creds)) return null;
  return creds;
}

export function iptvCredsSettingsServerLabel(
  creds: IptvPlaylistCredentials
): string {
  if (isPlainM3uPlaylistCredentials(creds)) return creds.playlistUrl.trim();
  return creds.server;
}

export function iptvCredsSettingsUsernameLabel(
  creds: IptvPlaylistCredentials
): string {
  if (isPlainM3uPlaylistCredentials(creds)) return "—";
  return creds.username;
}

export function normalizePlainM3uPlaylistUrl(url: string): string {
  return url.trim();
}

export function normalizeXtreamPlaylistCredentials(
  creds: {
    server: string;
    username: string;
    password: string;
  }
): XtreamPlaylistCredentials {
  return {
    kind: "xtream",
    server: normalizeServer(creds.server),
    username: creds.username.trim(),
    password: creds.password,
    playlistUrl: "",
  };
}

export function normalizeIptvPlaylistCredentials(
  raw: unknown
): IptvPlaylistCredentials | null {
  if (!raw || typeof raw !== "object") return null;
  const o = raw as Record<string, unknown>;
  if (o.kind === "plain-m3u") {
    if (typeof o.playlistUrl !== "string" || !o.playlistUrl.trim()) return null;
    try {
      const u = new URL(o.playlistUrl.trim());
      if (u.protocol !== "http:" && u.protocol !== "https:") return null;
      return {
        kind: "plain-m3u",
        server: "",
        username: "",
        password: "",
        playlistUrl: u.toString(),
      };
    } catch {
      return null;
    }
  }
  if (
    typeof o.server === "string" &&
    typeof o.username === "string" &&
    typeof o.password === "string"
  ) {
    return normalizeXtreamPlaylistCredentials({
      server: o.server,
      username: o.username,
      password: o.password,
    });
  }
  return null;
}

export function iptvPlaylistRequestHeaders(
  creds: IptvPlaylistCredentials
): Record<string, string> {
  if (isPlainM3uPlaylistCredentials(creds)) {
    return {
      "x-iptv-kind": "plain-m3u",
      "x-iptv-playlist-url": creds.playlistUrl.trim(),
    };
  }
  return {
    "x-iptv-kind": "xtream",
    "x-iptv-server": normalizeServer(creds.server),
    "x-iptv-username": creds.username.trim(),
    "x-iptv-password": creds.password,
  };
}

export function providerLabelFromIptvCreds(creds: IptvPlaylistCredentials): string {
  if (isPlainM3uPlaylistCredentials(creds)) {
    try {
      const host = new URL(creds.playlistUrl).hostname;
      return `M3U · ${host}`;
    } catch {
      return "M3U playlist";
    }
  }
  try {
    const host = new URL(creds.server).hostname;
    return `${creds.username} · ${host}`;
  } catch {
    return `${creds.username} · IPTV`;
  }
}

export function syntheticPlainM3uAuthResponse(
  creds: PlainM3uPlaylistCredentials
): AuthResponse {
  let host = "M3U";
  try {
    host = new URL(creds.playlistUrl).hostname;
  } catch {
    /* noop */
  }
  return {
    user_info: {
      username: "m3u",
      password: "",
      auth: 1,
      status: "Active",
      message: `Plain M3U playlist (${host})`,
    },
    server_info: {
      url: host,
      port: "",
      server_protocol: "http",
    },
  };
}

export function iptvPlaylistCredentialsEqual(
  a: IptvPlaylistCredentials,
  b: IptvPlaylistCredentials
): boolean {
  if (isPlainM3uPlaylistCredentials(a)) {
    return (
      isPlainM3uPlaylistCredentials(b) &&
      normalizePlainM3uPlaylistUrl(a.playlistUrl) ===
        normalizePlainM3uPlaylistUrl(b.playlistUrl)
    );
  }
  if (isPlainM3uPlaylistCredentials(b)) return false;
  return (
    normalizeServer(a.server) === normalizeServer(b.server) &&
    a.username.trim().toLowerCase() === b.username.trim().toLowerCase() &&
    a.password === b.password
  );
}