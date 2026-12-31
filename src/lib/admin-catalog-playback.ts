"use client";

import type { PlayerSource } from "@/store/player";
import type { VodCatalogMetadata } from "@/lib/vod-metadata/types";

type AdminResolvedStream = {
  url: string;
  sourceName: string;
};

type SharedResolvedStream = {
  url: string;
  sourceLabel: string;
};

export async function applyStreamSourceResolver(
  base: PlayerSource,
  catalog: Pick<VodCatalogMetadata, "kind" | "imdbId"> & {
    season?: number;
    episode?: number;
  },
  options: { canUseSources: boolean; useAdminResolveApi: boolean }
): Promise<PlayerSource> {
  if (!options.canUseSources || !catalog.imdbId) {
    return base;
  }
  const body: Record<string, unknown> = {
    kind: catalog.kind,
    imdbId: catalog.imdbId,
  };
  if (catalog.kind === "series") {
    body.season = catalog.season ?? 1;
    body.episode = catalog.episode ?? 1;
  }
  const endpoint = options.useAdminResolveApi
    ? "/api/admin/playback/resolve"
    : "/api/playback/sources/resolve";
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "content-type": "application/json" },
    cache: "no-store",
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    return base;
  }
  const data = (await res.json()) as {
    streams?: AdminResolvedStream[] | SharedResolvedStream[];
  };
  const streams = data.streams ?? [];
  if (!streams.length) {
    return base;
  }
  const labelOf = (s: AdminResolvedStream | SharedResolvedStream) =>
    "sourceName" in s ? s.sourceName : s.sourceLabel;
  const [first, ...rest] = streams;
  const playlistFallback = {
    url: base.url,
    sourceLabel: "Playlist",
    containerExt: base.containerExt,
  };
  return {
    ...base,
    url: first.url,
    sourceLabel: labelOf(first),
    playbackFallbacks: [
      ...rest.map((s) => ({ url: s.url, sourceLabel: labelOf(s) })),
      playlistFallback,
    ],
  };
}

/** @deprecated use applyStreamSourceResolver */
export const applyAdminStreamResolver = (
  base: PlayerSource,
  catalog: Parameters<typeof applyStreamSourceResolver>[1],
  isAdmin: boolean
) =>
  applyStreamSourceResolver(base, catalog, {
    canUseSources: isAdmin,
    useAdminResolveApi: true,
  });