import "server-only";

import { readIptvCredsFromRequest } from "@/lib/iptv-request-creds";
import { isPlainM3uPlaylistCredentials } from "@/lib/iptv-provider-creds";
import {
  resolveMoviePlayUrl,
  resolveSeriesEpisodePlayUrl,
} from "@/lib/vod-format-probe";
import { fetchCinemetaMeta, cinemetaMetaToCatalog } from "@/lib/vod-metadata/cinemeta";
import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";
import { findIptvFallbackMatch } from "@/lib/stream-sources/iptv-fallback";
import { readStreamSourcesSiteOptions } from "@/lib/stream-sources/settings";
import { resolveCatalogPlaybackForSession } from "@/lib/stream-sources/resolve-for-session";
import {
  toSharedPlaybackStreams,
  type SharedResolvedStream,
} from "@/lib/stream-sources/shared-playback";
import { logSourceResolve } from "@/lib/stream-sources/redact";
import {
  resolveVideoProvidersForCatalog,
  videoProvidersToPlaybackStreams,
} from "@/lib/video-providers/resolve";
import type { Session } from "next-auth";
import type { NextRequest } from "next/server";

export type PlaybackResolveResult =
  | {
      ok: true;
      streams: SharedResolvedStream[];
      unavailable?: false;
      usedIptvFallback?: boolean;
    }
  | { ok: false; unavailable: true; message: string; reason: string };

function parseResolveOptions(body: Record<string, unknown>) {
  const sourceId = String(body.sourceId ?? "").trim() || undefined;
  const preferPlaylist = body.preferPlaylist === true;
  return { sourceId, preferPlaylist };
}

async function iptvPlaylistStream(
  req: NextRequest,
  ref: CatalogPlaybackRef
): Promise<SharedResolvedStream | null> {
  const creds = readIptvCredsFromRequest(req);
  if (!creds || isPlainM3uPlaylistCredentials(creds)) return null;
  const metaRaw = await fetchCinemetaMeta(ref.kind, ref.imdbId);
  const meta = cinemetaMetaToCatalog(ref.kind, metaRaw);
  const match = await findIptvFallbackMatch(creds, ref, {
    title: meta?.name ?? ref.imdbId,
    year: meta?.year,
    tmdbId: meta?.tmdbId,
  });
  if (!match) return null;
  if (match.kind === "movie") {
    const { proxyUrl } = await resolveMoviePlayUrl(creds, {
      stream_id: match.streamId,
      container_extension: "mp4",
    });
    return { url: proxyUrl, sourceLabel: "Playlist" };
  }
  const info = await import("@/lib/xtream-server-vod-info").then((m) =>
    m.fetchSeriesInfoOnServer(creds, match.seriesId)
  );
  const seasonKey = String(match.season);
  const ep = (info?.episodes?.[seasonKey] ?? []).find(
    (e) => Number(e.episode_num) === match.episode
  );
  if (!ep) return null;
  const { proxyUrl } = await resolveSeriesEpisodePlayUrl(creds, ep);
  return { url: proxyUrl, sourceLabel: "Playlist" };
}

export async function resolveSharedPlayback(
  session: Session,
  req: NextRequest,
  ref: CatalogPlaybackRef,
  body: Record<string, unknown>
): Promise<PlaybackResolveResult> {
  const { sourceId, preferPlaylist } = parseResolveOptions(body);

  if (preferPlaylist) {
    const playlist = await iptvPlaylistStream(req, ref);
    if (playlist) {
      return { ok: true, streams: [playlist], usedIptvFallback: true };
    }
    return {
      ok: false,
      unavailable: true,
      reason: "playlist_missing",
      message: "No matching title on your IPTV playlist.",
    };
  }

  const onlyIds = sourceId ? [sourceId] : undefined;
  const tmdbId = String(body.tmdbId ?? body.mediaId ?? "").trim() || undefined;
  const mediaId = String(body.mediaId ?? body.tmdbId ?? "").trim() || undefined;

  const resolved = await resolveCatalogPlaybackForSession(
    session,
    ref,
    onlyIds
  );
  let mergedResolved = resolved;
  if (!sourceId) {
    const videoProviderRows = await resolveVideoProvidersForCatalog(ref, {
      tmdbId,
      mediaId,
    });
    const videoStreams = videoProvidersToPlaybackStreams(videoProviderRows);
    mergedResolved = [...videoStreams, ...resolved];
  }
  const options = await readStreamSourcesSiteOptions();
  const streams = toSharedPlaybackStreams(mergedResolved, {
    userId: session.user?.id ?? null,
    braveEmbedProxyEnabled: options.braveEmbedProxyEnabled,
  });
  if (streams.length) {
    return { ok: true, streams };
  }

  const userId = session.user?.id ?? null;
  if (options.iptvFallbackEnabled && !sourceId) {
    const playlist = await iptvPlaylistStream(req, ref);
    if (playlist) {
      logSourceResolve({
        userId,
        sourceId: null,
        outcome: "iptv_fallback",
        reason: "fallback_enabled",
      });
      return { ok: true, streams: [playlist], usedIptvFallback: true };
    }
  }

  const reason = !options.iptvFallbackEnabled
    ? "fallback_off"
    : sourceId
      ? "picked_source_unavailable"
      : "fallback_no_playlist_match";
  logSourceResolve({ userId, sourceId: sourceId ?? null, outcome: "unavailable", reason });
  return {
    ok: false,
    unavailable: true,
    reason,
    message:
      reason === "fallback_off"
        ? "No source could play this: none of your sources returned a stream. IPTV fallback is off."
        : reason === "picked_source_unavailable"
          ? "No source could play this: the chosen source returned no stream."
          : "No source could play this: none of your sources returned a stream and your IPTV playlist has no match.",
  };
}