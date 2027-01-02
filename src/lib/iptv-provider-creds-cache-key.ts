import "server-only";

import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import {
  isPlainM3uPlaylistCredentials,
  normalizePlainM3uPlaylistUrl,
} from "@/lib/iptv-provider-creds";
import { normalizeServer } from "@/lib/utils";
import { createHash } from "node:crypto";

export function iptvPlaylistCacheKey(creds: IptvPlaylistCredentials): string {
  if (isPlainM3uPlaylistCredentials(creds)) {
    return createHash("sha256")
      .update(`plain-m3u\x1f${normalizePlainM3uPlaylistUrl(creds.playlistUrl)}`)
      .digest("hex");
  }
  return createHash("sha256")
    .update(
      `${normalizeServer(creds.server)}\x1f${creds.username.trim()}\x1f${creds.password}`
    )
    .digest("hex");
}