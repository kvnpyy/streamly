"use client";

import { iptvClientHeaders } from "@/lib/iptv-client-headers";
import {
  decideCatalogPlayback,
  NO_SOURCE_MESSAGE,
  type ResolvedOutcome,
} from "@/lib/stream-sources/playback-decision";
import type { VodCatalogMetadata } from "@/lib/vod-metadata/types";
import type { PlayerSource } from "@/store/player";
import type { XtreamCredentials } from "@/lib/xtream-types";

export type PlayFromChoice =
  | { type: "auto" }
  | { type: "source"; sourceId: string }
  | { type: "playlist" };

type ResolveOpts = {
  accessReady: boolean;
  canUseSources: boolean;
  iptvFallbackEnabled: boolean;
  sourcesMode: boolean;
  useAdminResolveApi: boolean;
  creds: XtreamCredentials | null;
  pick: PlayFromChoice;
};

type ResolvedStream = {
  url: string;
  sourceName?: string;
  sourceLabel?: string;
  embed?: boolean;
  proxyUrl?: string;
  embedSandbox?: boolean;
};

export async function resolveCatalogStreamPlayback(
  base: PlayerSource | null,
  catalog: Pick<VodCatalogMetadata, "kind" | "imdbId"> & {
    season?: number;
    episode?: number;
    tmdbId?: string | null;
    mediaId?: string | null;
  },
  options: ResolveOpts
): Promise<
  | { ok: true; source: PlayerSource }
  | { ok: false; message: string; waiting?: boolean }
> {
  const common = {
    accessReady: options.accessReady,
    canUseSources: options.canUseSources,
    iptvFallbackEnabled: options.iptvFallbackEnabled,
    hasPlaylistBase: base != null,
    pick: options.pick.type,
  } as const;
  if (!options.accessReady) {
    return { ok: false, waiting: true, message: "Checking source access…" };
  }
  if (!options.canUseSources) {
    const d = decideCatalogPlayback({ ...common, resolved: null });
    if (d.action === "play-playlist" && base) return { ok: true, source: base };
    return { ok: false, message: "Playback is not available." };
  }
  if (
    options.pick.type === "auto" &&
    !options.sourcesMode &&
    base
  ) {
    return { ok: true, source: { ...base, embedPlayback: false } };
  }

  let outcome: ResolvedOutcome;
  let streams: ResolvedStream[] = [];
  let usedIptvFallback = false;
  let serverMessage: string | undefined;
  if (!catalog.imdbId) {
    outcome = { ok: false, reason: "no_imdb_id" };
  } else {
    const body: Record<string, unknown> = {
      kind: catalog.kind,
      imdbId: catalog.imdbId,
    };
    if (catalog.kind === "series") {
      body.season = catalog.season ?? 1;
      body.episode = catalog.episode ?? 1;
    }
    const tmdbId = catalog.tmdbId?.trim() || catalog.mediaId?.trim();
    if (tmdbId) {
      body.tmdbId = tmdbId;
      body.mediaId = tmdbId;
    }
    if (options.pick.type === "source") {
      body.sourceId = options.pick.sourceId;
    } else if (options.pick.type === "playlist") {
      body.preferPlaylist = true;
    }
    const endpoint = options.useAdminResolveApi
      ? "/api/admin/playback/resolve"
      : "/api/playback/sources/resolve";
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (options.creds) {
      Object.assign(headers, iptvClientHeaders(options.creds));
    }
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        cache: "no-store",
        body: JSON.stringify(body),
      });
      const data = (await res.json().catch(() => ({}))) as {
        streams?: ResolvedStream[];
        usedIptvFallback?: boolean;
        message?: string;
        error?: string;
        reason?: string;
      };
      streams = res.ok ? (data.streams ?? []) : [];
      usedIptvFallback = data.usedIptvFallback === true;
      serverMessage = data.message || data.error;
      outcome = streams.length
        ? { ok: true, includesPlaylist: usedIptvFallback }
        : { ok: false, reason: data.reason ?? "no_source_stream" };
    } catch {
      outcome = { ok: false, reason: "request_failed" };
    }
  }

  if (options.pick.type === "playlist" && !outcome.ok) {
    return {
      ok: false,
      message: serverMessage || "No matching title on your IPTV playlist.",
    };
  }

  const decision = decideCatalogPlayback({ ...common, resolved: outcome });
  if (decision.action === "play-playlist" && base) {
    return { ok: true, source: base };
  }
  if (decision.action !== "play-resolved") {
    const message =
      decision.action === "unavailable"
        ? decision.message
        : `${NO_SOURCE_MESSAGE}.`;
    return { ok: false, message };
  }

  const labelOf = (s: ResolvedStream) => s.sourceName || s.sourceLabel || "Source";
  const [first, ...rest] = streams;
  const allServers = streams.map((s) => ({
    url: s.url,
    sourceLabel: labelOf(s),
    embedPlayback: s.embed === true,
    embedProxyUrl: s.proxyUrl,
    embedSandbox: s.embedSandbox,
  }));
  const source: PlayerSource = {
    ...(base ?? {
      kind: catalog.kind,
      id: 0,
      title: "",
      url: first.url,
    }),
    url: first.url,
    sourceLabel: labelOf(first),
    embedPlayback: first.embed === true,
    embedProxyUrl: first.proxyUrl,
    embedSandbox: first.embedSandbox,
    catalogProviderServers: allServers.length > 1 ? allServers : undefined,
    catalogProviderIndex: 0,
    playbackFallbacks: [
      ...rest.map((s) => ({
        url: s.url,
        sourceLabel: labelOf(s),
        embedPlayback: s.embed === true,
        embedProxyUrl: s.proxyUrl,
        embedSandbox: s.embedSandbox,
      })),
      ...(decision.attachPlaylistFallback && base
        ? [
            {
              url: base.url,
              sourceLabel: "Playlist",
              containerExt: base.containerExt,
            },
          ]
        : []),
    ],
  };
  return { ok: true, source };
}
