"use client";

import { iptvClientHeaders } from "@/lib/iptv-client-headers";
import type { VodCatalogMetadata } from "@/lib/vod-metadata/types";
import type { PlayerSource } from "@/store/player";
import type { XtreamCredentials } from "@/lib/xtream-types";

export type PlayFromChoice =
  | { type: "auto" }
  | { type: "source"; sourceId: string }
  | { type: "playlist" };

type ResolveOpts = {
  canUseSources: boolean;
  useAdminResolveApi: boolean;
  creds: XtreamCredentials | null;
  pick: PlayFromChoice;
};

export async function resolveCatalogStreamPlayback(
  base: PlayerSource | null,
  catalog: Pick<VodCatalogMetadata, "kind" | "imdbId"> & {
    season?: number;
    episode?: number;
  },
  options: ResolveOpts
): Promise<
  | { ok: true; source: PlayerSource }
  | { ok: false; message: string }
> {
  if (!options.canUseSources || !catalog.imdbId) {
    if (base) return { ok: true, source: base };
    return { ok: false, message: "Playback is not available." };
  }
  const body: Record<string, unknown> = {
    kind: catalog.kind,
    imdbId: catalog.imdbId,
  };
  if (catalog.kind === "series") {
    body.season = catalog.season ?? 1;
    body.episode = catalog.episode ?? 1;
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
  const res = await fetch(endpoint, {
    method: "POST",
    headers,
    cache: "no-store",
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    const err = (await res.json().catch(() => ({}))) as {
      message?: string;
      error?: string;
    };
    return {
      ok: false,
      message:
        err.message ||
        err.error ||
        "No stream available from your sources or playlist.",
    };
  }
  const data = (await res.json()) as {
    streams?: Array<{
      url: string;
      sourceName?: string;
      sourceLabel?: string;
      embed?: boolean;
    }>;
  };
  const streams = data.streams ?? [];
  if (!streams.length) {
    return { ok: false, message: "No stream available." };
  }
  const labelOf = (s: (typeof streams)[0]) => s.sourceName || s.sourceLabel || "Source";
  const [first, ...rest] = streams;
  const playlistFallback =
    base ?
      {
        url: base.url,
        sourceLabel: "Playlist",
        containerExt: base.containerExt,
      }
    : null;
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
    playbackFallbacks: [
      ...rest.map((s) => ({
        url: s.url,
        sourceLabel: labelOf(s),
        embedPlayback: s.embed === true,
      })),
      ...(playlistFallback ? [playlistFallback] : []),
    ],
  };
  return { ok: true, source };
}