"use client";

import type { PlayerSource } from "@/store/player";
import type { VodCatalogMetadata } from "@/lib/vod-metadata/types";

type ResolvedStream = {
  url: string;
  sourceId: string;
  sourceName: string;
};

export async function applyAdminStreamResolver(
  base: PlayerSource,
  catalog: Pick<VodCatalogMetadata, "kind" | "imdbId"> & {
    season?: number;
    episode?: number;
  },
  isAdmin: boolean
): Promise<PlayerSource> {
  if (!isAdmin || !catalog.imdbId) {
    return { ...base, sourceLabel: base.sourceLabel ?? "Playlist" };
  }
  const body: Record<string, unknown> = {
    kind: catalog.kind,
    imdbId: catalog.imdbId,
  };
  if (catalog.kind === "series") {
    body.season = catalog.season ?? 1;
    body.episode = catalog.episode ?? 1;
  }
  const res = await fetch("/api/admin/playback/resolve", {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    return { ...base, sourceLabel: "Playlist" };
  }
  const data = (await res.json()) as { streams?: ResolvedStream[] };
  const streams = data.streams ?? [];
  if (!streams.length) {
    return { ...base, sourceLabel: "Playlist" };
  }
  const [first, ...rest] = streams;
  const playlistFallback = {
    url: base.url,
    sourceLabel: "Playlist",
    containerExt: base.containerExt,
  };
  return {
    ...base,
    url: first.url,
    sourceLabel: first.sourceName,
    playbackFallbacks: [
      ...rest.map((s) => ({ url: s.url, sourceLabel: s.sourceName })),
      playlistFallback,
    ],
  };
}