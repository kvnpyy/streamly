import { CONTINUE_PROGRESS_MIN_SEC } from "@/lib/continue-watching";
import { vodResumeStorageKey } from "@/lib/player-vod-resume";
import { catalogSeriesEpisodeResumeKey, catalogSeriesStreamId } from "@/lib/catalog-sources-resume";
import type { Favorite, RecentItem } from "@/lib/prefs-item-types";

export function catalogMyListCount(favorites: Favorite[]): number {
  return favorites.filter((f) => f.kind === "movie" || f.kind === "series").length;
}

export function catalogContinueCount(
  recents: RecentItem[],
  vodResumeSec: Record<string, number>,
  accountKey: string
): number {
  const seenSeriesImdb = new Set<string>();
  let n = 0;
  for (const r of recents) {
    const meta = r.meta as
      | {
          imdbId?: string;
          tmdbId?: string;
          season?: number;
          episode?: number;
          catalogPlaybackStarted?: number;
        }
      | undefined;
    const imdbId = meta?.imdbId?.trim();
    if (!imdbId?.startsWith("tt")) continue;
    if (r.kind === "movie") {
      const resumeKey = vodResumeStorageKey(accountKey, {
        kind: "movie",
        id: r.id,
        title: r.name,
        url: "",
      });
      const sec = resumeKey ? (vodResumeSec[resumeKey] ?? 0) : 0;
      const started = (meta?.catalogPlaybackStarted ?? 0) > 0;
      if (!started && sec < CONTINUE_PROGRESS_MIN_SEC) continue;
      n += 1;
    } else if (r.kind === "series") {
      if (seenSeriesImdb.has(imdbId)) continue;
      seenSeriesImdb.add(imdbId);
      const season = meta?.season;
      const episode = meta?.episode;
      let sec = 0;
      if (season != null && episode != null) {
        const resumeKey =
          catalogSeriesEpisodeResumeKey(
            accountKey,
            meta?.tmdbId ?? String(r.id),
            season,
            episode
          ) ??
          vodResumeStorageKey(accountKey, {
            kind: "series",
            id: r.id,
            streamId: catalogSeriesStreamId(season, episode),
            title: r.name,
            url: "",
          });
        sec = resumeKey ? (vodResumeSec[resumeKey] ?? 0) : 0;
      }
      if (sec > 0 && sec < CONTINUE_PROGRESS_MIN_SEC) continue;
      n += 1;
    }
    if (n >= 12) break;
  }
  return n;
}

export function catalogContinueCountForKind(
  kind: "movie" | "series",
  recents: RecentItem[],
  vodResumeSec: Record<string, number>,
  accountKey: string | undefined
): number {
  if (!accountKey) return 0;
  let n = 0;
  for (const r of recents) {
    if (r.kind !== kind) continue;
    const meta = r.meta as
      | { imdbId?: string; catalogPlaybackStarted?: number }
      | undefined;
    const imdbId = meta?.imdbId;
    if (!imdbId?.startsWith("tt")) continue;
    if (kind === "movie") {
      const resumeKey = vodResumeStorageKey(accountKey, {
        kind: "movie",
        id: r.id,
        title: r.name,
        url: "",
      });
      const sec = resumeKey ? (vodResumeSec[resumeKey] ?? 0) : 0;
      if (!meta?.catalogPlaybackStarted && sec < CONTINUE_PROGRESS_MIN_SEC) continue;
    }
    n += 1;
    if (n >= 12) break;
  }
  return n;
}