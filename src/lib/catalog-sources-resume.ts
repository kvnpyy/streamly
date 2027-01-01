import { CONTINUE_PROGRESS_MIN_SEC } from "@/lib/continue-watching";
import { vodResumeCompletedSec, vodResumeStorageKey } from "@/lib/player-vod-resume";

/** Stable stream id for catalog Sources series playback + resume (per season/episode). */
export function catalogSeriesStreamId(season: number, episode: number): number {
  return season * 1000 + episode;
}

export function catalogSeriesEpisodeResumeKey(
  accountKey: string | undefined,
  tmdbId: string | null | undefined,
  season: number,
  episode: number
): string | null {
  const id = Number(tmdbId);
  if (!accountKey || !Number.isFinite(id) || id <= 0) return null;
  return vodResumeStorageKey(accountKey, {
    kind: "series",
    id,
    streamId: catalogSeriesStreamId(season, episode),
    title: "",
    url: "",
  });
}

export function catalogEpisodeProgressPct(
  resumeSec: number,
  runtimeMinutes?: number | null
): number | null {
  const durationSec =
    runtimeMinutes != null && runtimeMinutes > 0 ? runtimeMinutes * 60 : 0;
  if (durationSec <= 0 || resumeSec < CONTINUE_PROGRESS_MIN_SEC) return null;
  const completedAt = vodResumeCompletedSec(durationSec);
  if (resumeSec >= completedAt) return 100;
  return Math.min(100, Math.round((resumeSec / durationSec) * 100));
}