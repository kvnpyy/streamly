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
import { isEpisodeAired } from "@/lib/vod-metadata/episode-aired";
import { logSourceResolve } from "@/lib/stream-sources/redact";
import type {
  AdminStreamSource,
  CatalogPlaybackRef,
  ResolvedPlaybackStream,
} from "@/lib/stream-sources/types";

export type ResolveLogContext = { userId: string | null };

async function resolveEmbedSource(
  source: AdminStreamSource,
  ref: CatalogPlaybackRef
): Promise<{ row: ResolvedPlaybackStream | null; reason?: string }> {
  const template = pickEmbedTemplate(
    source.embedMovieUrlTemplate,
    source.embedTvUrlTemplate,
    ref
  );
  if (!template) return { row: null, reason: "missing_embed_template" };
  const metaRaw = await fetchCinemetaMeta(ref.kind, ref.imdbId);
  const meta = cinemetaMetaToCatalog(ref.kind, metaRaw);
  if (ref.kind === "series" && ref.season != null && ref.episode != null) {
    const match = meta?.episodes?.find(
      (ep) => ep.season === ref.season && ep.episode === ref.episode
    );
    if (match && !isEpisodeAired(match)) {
      return { row: null, reason: "episode_not_aired" };
    }
  }
  const filled = fillEmbedPlayerTemplate(template, {
    imdbId: ref.imdbId,
    tmdbId: meta?.tmdbId ?? null,
    season: ref.season,
    episode: ref.episode,
  });
  if (!filled) return { row: null, reason: "template_not_fillable" };
  return {
    row: {
      url: filled,
      sourceId: source.id,
      sourceName: source.name,
      qualityScore: 250,
      latencyMs: 0,
      embed: true,
    },
  };
}

export async function resolveSourcesSequential(
  sources: AdminStreamSource[],
  ref: CatalogPlaybackRef,
  fetchFn: FetchFn = defaultFetchWithTimeout,
  log: ResolveLogContext = { userId: null }
): Promise<ResolvedPlaybackStream[]> {
  if (ref.kind === "series" && ref.season != null && ref.episode != null) {
    const metaRaw = await fetchCinemetaMeta("series", ref.imdbId);
    const meta = cinemetaMetaToCatalog("series", metaRaw);
    const match = meta?.episodes?.find(
      (ep) => ep.season === ref.season && ep.episode === ref.episode
    );
    if (match && !isEpisodeAired(match)) {
      logSourceResolve({
        userId: log.userId,
        sourceId: null,
        outcome: "skipped",
        reason: "episode_not_aired",
      });
      return [];
    }
  }
  if (!sources.length) {
    logSourceResolve({
      userId: log.userId,
      sourceId: null,
      outcome: "skipped",
      reason: "no_sources",
    });
  }
  const embedRows: ResolvedPlaybackStream[] = [];
  for (const source of sources) {
    if (source.protocol === "embed_player") {
      const { row, reason } = await resolveEmbedSource(source, ref);
      if (row) {
        logSourceResolve({
          userId: log.userId,
          sourceId: source.id,
          outcome: "resolved",
          reason: "embed_player",
        });
        embedRows.push(row);
      } else {
        logSourceResolve({
          userId: log.userId,
          sourceId: source.id,
          outcome: "skipped",
          reason,
        });
      }
      continue;
    }
    try {
      const rows = await fetchSourceStreams(source, ref, fetchFn);
      if (rows.length) {
        logSourceResolve({
          userId: log.userId,
          sourceId: source.id,
          outcome: "resolved",
          reason: source.protocol,
        });
        return rankResolvedStreams(rows);
      }
      logSourceResolve({
        userId: log.userId,
        sourceId: source.id,
        outcome: "skipped",
        reason: "no_streams_returned",
      });
    } catch {
      logSourceResolve({
        userId: log.userId,
        sourceId: source.id,
        outcome: "failed",
        reason: "request_failed",
      });
    }
  }
  if (embedRows.length > 0) return embedRows;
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
