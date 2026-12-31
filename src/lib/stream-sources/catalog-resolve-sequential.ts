import {
  fetchCinemetaMeta,
  cinemetaMetaToCatalog,
} from "@/lib/vod-metadata/cinemeta";
import {
  defaultFetchWithTimeout,
  fetchSourceStreams,
  rankResolvedStreams,
  type FetchFn,
} from "@/lib/stream-sources/resolver";
import {
  fillEmbedPlayerTemplate,
  pickEmbedTemplate,
} from "@/lib/stream-sources/embed-template";
import type {
  AdminStreamSource,
  CatalogPlaybackRef,
  ResolvedPlaybackStream,
} from "@/lib/stream-sources/types";

async function resolveEmbedSource(
  source: AdminStreamSource,
  ref: CatalogPlaybackRef
): Promise<ResolvedPlaybackStream | null> {
  const template = pickEmbedTemplate(
    source.embedMovieUrlTemplate,
    source.embedTvUrlTemplate,
    ref
  );
  if (!template) return null;
  const metaRaw = await fetchCinemetaMeta(ref.kind, ref.imdbId);
  const meta = cinemetaMetaToCatalog(ref.kind, metaRaw);
  const filled = fillEmbedPlayerTemplate(template, {
    imdbId: ref.imdbId,
    tmdbId: meta?.tmdbId ?? null,
    season: ref.season,
    episode: ref.episode,
  });
  if (!filled) return null;
  return {
    url: filled,
    sourceId: source.id,
    sourceName: source.name,
    qualityScore: 250,
    latencyMs: 0,
    embed: true,
  };
}

export async function resolveSourcesSequential(
  sources: AdminStreamSource[],
  ref: CatalogPlaybackRef,
  fetchFn: FetchFn = defaultFetchWithTimeout
): Promise<ResolvedPlaybackStream[]> {
  for (const source of sources) {
    if (source.protocol === "embed_player") {
      const row = await resolveEmbedSource(source, ref);
      if (row) return [row];
      continue;
    }
    try {
      const rows = await fetchSourceStreams(source, ref, fetchFn);
      if (rows.length) return rankResolvedStreams(rows);
    } catch {
      /* try next source */
    }
  }
  return [];
}

export function orderSourcesForPlayback(
  sources: AdminStreamSource[],
  preferSourceId?: string
): AdminStreamSource[] {
  const ordered = [...sources].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
  );
  if (!preferSourceId) return ordered;
  const idx = ordered.findIndex((s) => s.id === preferSourceId);
  if (idx <= 0) return ordered;
  const picked = ordered[idx]!;
  const rest = ordered.filter((_, i) => i !== idx);
  return [picked, ...rest];
}