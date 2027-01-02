import "server-only";

import {
  fetchCinemetaMeta,
  cinemetaMetaToCatalog,
} from "@/lib/vod-metadata/cinemeta";
import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";
import {
  fillProviderUrlTemplate,
  pickProviderTemplate,
} from "@/lib/video-providers/template";
import { rankVideoProviderRows, toResolvedStreams } from "@/lib/video-providers/rank";
import { listVideoProviders } from "@/lib/video-providers/store";
import type { ResolvedVideoProviderStream } from "@/lib/video-providers/types";
import type { ResolvedPlaybackStream } from "@/lib/stream-sources/types";

export type VideoProviderResolveIds = {
  tmdbId?: string | null;
  mediaId?: string | null;
};

export function buildProviderTemplateContext(
  ref: CatalogPlaybackRef,
  ids: VideoProviderResolveIds
): {
  mediaId: string | null;
  tmdbId: string | null;
  imdbId: string;
  season?: number;
  episode?: number;
} {
  const tmdbId = ids.tmdbId?.trim() || ids.mediaId?.trim() || null;
  const mediaId = ids.mediaId?.trim() || ids.tmdbId?.trim() || null;
  return {
    mediaId,
    tmdbId,
    imdbId: ref.imdbId,
    season: ref.season,
    episode: ref.episode,
  };
}

export function resolveVideoProvidersSync(
  providers: Awaited<ReturnType<typeof listVideoProviders>>,
  ref: CatalogPlaybackRef,
  ids: VideoProviderResolveIds
): ResolvedVideoProviderStream[] {
  const ctx = buildProviderTemplateContext(ref, ids);
  const kind = ref.kind === "movie" ? "movie" : "series";
  const filled = providers.map((p) => {
    const template = pickProviderTemplate(
      p.baseUrlTemplate,
      p.tvUrlTemplate,
      kind
    );
    const url = fillProviderUrlTemplate(template, ctx);
    return { ...p, url };
  });
  const ranked = rankVideoProviderRows(filled);
  return toResolvedStreams(ranked as Array<(typeof filled)[number] & { url: string }>);
}

export async function resolveVideoProvidersForCatalog(
  ref: CatalogPlaybackRef,
  ids: VideoProviderResolveIds = {}
): Promise<ResolvedVideoProviderStream[]> {
  const providers = await listVideoProviders();
  let tmdbId = ids.tmdbId?.trim() || ids.mediaId?.trim() || null;
  if (!tmdbId) {
    const metaRaw = await fetchCinemetaMeta(ref.kind, ref.imdbId);
    const meta = cinemetaMetaToCatalog(ref.kind, metaRaw);
    tmdbId = meta?.tmdbId?.trim() || null;
  }
  return resolveVideoProvidersSync(providers, ref, {
    tmdbId,
    mediaId: tmdbId,
  });
}

export function videoProvidersToPlaybackStreams(
  rows: ResolvedVideoProviderStream[]
): ResolvedPlaybackStream[] {
  return rows.map((row) => ({
    url: row.url,
    sourceId: row.providerId,
    sourceName: row.providerName,
    qualityScore: row.priorityWeight,
    latencyMs: row.latencyMs,
    embed: row.kind === "embed",
    embedSandbox: row.embedSandbox,
  }));
}