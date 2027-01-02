import {
  type IptvPlaylistCredentials,
  normalizeIptvPlaylistCredentials,
} from "@/lib/iptv-provider-creds";
import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";

import { recordIptvApiError } from "@/lib/iptv-api-error-metrics";
import { normalizeServer } from "@/lib/utils";

/** Read playlist credentials from inbound proxy headers (`x-iptv-*`). */
export function readIptvCredsFromRequest(
  req: NextRequest
): IptvPlaylistCredentials | null {
  const kind = req.headers.get("x-iptv-kind")?.trim();
  if (kind === "plain-m3u") {
    const playlistUrl = req.headers.get("x-iptv-playlist-url")?.trim();
    if (!playlistUrl) return null;
    return normalizeIptvPlaylistCredentials({
      kind: "plain-m3u",
      playlistUrl,
    });
  }

  const serverRaw = req.headers.get("x-iptv-server");
  const username = req.headers.get("x-iptv-username");
  const password = req.headers.get("x-iptv-password");
  if (!serverRaw?.trim() || !username?.trim() || password === null) return null;
  return normalizeIptvPlaylistCredentials({
    kind: "xtream",
    server: normalizeServer(serverRaw),
    username: username.trim(),
    password,
  });
}

/** Like {@link readIptvCredsFromRequest} but records metrics and returns a 400 response when missing. */
export function requireIptvCredsFromRequest(
  req: NextRequest
): IptvPlaylistCredentials | NextResponse {
  const creds = readIptvCredsFromRequest(req);
  if (!creds) {
    recordIptvApiError("missing_credentials");
    return NextResponse.json({ error: "Missing credentials" }, { status: 400 });
  }
  return creds;
}