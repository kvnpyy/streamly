import "server-only";

import {
  catalogTitleEntriesFromMovies,
  catalogTitleEntriesFromSeries,
} from "@/lib/discovery/tmdb-match";
import { extractYear, normalizeDiscoveryTitle } from "@/lib/discovery/normalize-title";
import { getCachedSeriesCatalogEntry, getCachedVodCatalogEntry } from "@/lib/vod-catalog-server-cache";
import { seriesExternalIds } from "@/lib/tmdb-episode-titles";
import { normalizeImdbId } from "@/lib/vod-metadata/match-id";
import { fetchSeriesInfoOnServer } from "@/lib/xtream-server-vod-info";
import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";
import type { XtreamCredentials } from "@/lib/xtream-types";
import { parsePositiveRouteId } from "@/lib/utils";

function titleSimilarity(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const aTokens = new Set(a.split(" ").filter(Boolean));
  const bTokens = new Set(b.split(" ").filter(Boolean));
  if (!aTokens.size || !bTokens.size) return 0;
  let overlap = 0;
  for (const t of aTokens) {
    if (bTokens.has(t)) overlap++;
  }
  return overlap / Math.max(aTokens.size, bTokens.size);
}

export type IptvFallbackMatch =
  | { kind: "movie"; streamId: number }
  | { kind: "series"; seriesId: number; season: number; episode: number; episodeStreamId: number };

export async function findIptvFallbackMatch(
  creds: XtreamCredentials,
  ref: CatalogPlaybackRef,
  meta: {
    title: string;
    year?: string | null;
    tmdbId?: string | null;
  }
): Promise<IptvFallbackMatch | null> {
  const targetImdb = normalizeImdbId(ref.imdbId);
  const normTitle = normalizeDiscoveryTitle(meta.title);
  const targetYear = extractYear(meta.year ?? "");

  if (ref.kind === "movie") {
    const { bundle } = await getCachedVodCatalogEntry(creds);
    for (const m of bundle.streams ?? []) {
      const info = m as { imdb_id?: string };
      if (info.imdb_id && normalizeImdbId(info.imdb_id) === targetImdb) {
        const id = parsePositiveRouteId(m.stream_id);
        if (id != null) return { kind: "movie", streamId: id };
      }
    }
    const entries = catalogTitleEntriesFromMovies(
      bundle.streams ?? [],
      (m) => parsePositiveRouteId(m.stream_id)
    );
    let best: { id: number; score: number } | null = null;
    for (const e of entries) {
      let score = titleSimilarity(normTitle, e.normalized);
      if (targetYear && e.year === targetYear) score += 0.15;
      if (score >= 0.72 && (!best || score > best.score)) {
        best = { id: e.id, score };
      }
    }
    if (best) return { kind: "movie", streamId: best.id };

    return null;
  }

  const { bundle } = await getCachedSeriesCatalogEntry(creds);
  for (const s of bundle.streams ?? []) {
    const sid = parsePositiveRouteId(s.series_id);
    if (sid == null) continue;
    const ids = seriesExternalIds(s as object);
    if (ids.imdbId && normalizeImdbId(ids.imdbId) === targetImdb) {
      const info = await fetchSeriesInfoOnServer(creds, sid);
      const season = String(ref.season ?? 1);
      const epNum = ref.episode ?? 1;
      const ep = (info?.episodes?.[season] ?? []).find(
        (e) => Number(e.episode_num) === epNum
      );
      const episodeStreamId = ep ? parsePositiveRouteId(ep.id) : null;
      if (episodeStreamId != null) {
        return {
          kind: "series",
          seriesId: sid,
          season: ref.season ?? 1,
          episode: epNum,
          episodeStreamId,
        };
      }
    }
  }

  const entries = catalogTitleEntriesFromSeries(
    bundle.streams ?? [],
    (s) => parsePositiveRouteId(s.series_id)
  );
  let bestSeries: { id: number; score: number } | null = null;
  for (const e of entries) {
    let score = titleSimilarity(normTitle, e.normalized);
    if (targetYear && e.year === targetYear) score += 0.15;
    if (score >= 0.72 && (!bestSeries || score > bestSeries.score)) {
      bestSeries = { id: e.id, score };
    }
  }
  if (bestSeries) {
    const info = await fetchSeriesInfoOnServer(creds, bestSeries.id);
    const season = String(ref.season ?? 1);
    const epNum = ref.episode ?? 1;
    const ep = (info?.episodes?.[season] ?? []).find(
      (e) => Number(e.episode_num) === epNum
    );
    const episodeStreamId = ep ? parsePositiveRouteId(ep.id) : null;
    if (episodeStreamId != null) {
      return {
        kind: "series",
        seriesId: bestSeries.id,
        season: ref.season ?? 1,
        episode: epNum,
        episodeStreamId,
      };
    }
  }

  return null;
}