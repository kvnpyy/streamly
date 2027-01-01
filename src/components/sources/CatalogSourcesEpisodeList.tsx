"use client";

import { CatalogSeasonPicker } from "@/components/catalog/CatalogSeasonPicker";
import type { EnrichedEpisode } from "@/lib/vod-metadata/types";
import {
  catalogEpisodeProgressPct,
  catalogSeriesEpisodeResumeKey,
} from "@/lib/catalog-sources-resume";
import { CONTINUE_PROGRESS_MIN_SEC } from "@/lib/continue-watching";
import { buildImageProxy } from "@/lib/xtream";
import { browseAccountKey } from "@/store/preferences";
import { useAuth } from "@/store/auth";
import { usePrefs } from "@/store/preferences";
import { Play } from "lucide-react";
import { cn } from "@/lib/utils";

function formatEpisodeRuntime(minutes?: number | null): string | null {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

function formatAirDate(released?: string): string | null {
  if (!released?.trim()) return null;
  const d = released.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(d)) {
    try {
      return new Date(`${d}T12:00:00`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
        year: "numeric",
      });
    } catch {
      return d;
    }
  }
  return d;
}

type CatalogSourcesEpisodeListProps = {
  imdbId: string;
  tmdbId: string | null;
  seriesBackdrop?: string | null;
  seriesPoster?: string | null;
  seasons: string[];
  activeSeason: string;
  onSeasonChange: (season: string) => void;
  episodes: EnrichedEpisode[];
  onPlayEpisode: (episode: number) => void;
  playDisabled?: boolean;
  playingEpisode?: number | null;
};

export function CatalogSourcesEpisodeList({
  tmdbId,
  seriesBackdrop,
  seriesPoster,
  seasons,
  activeSeason,
  onSeasonChange,
  episodes,
  onPlayEpisode,
  playDisabled,
  playingEpisode,
}: CatalogSourcesEpisodeListProps) {
  const creds = useAuth((s) => s.creds);
  const accountKey = creds ? browseAccountKey(creds) : undefined;
  const vodResumeSec = usePrefs((s) => s.vodResumeSec);

  const stillFallback =
    buildImageProxy(seriesBackdrop || seriesPoster) ?? undefined;

  return (
    <div className="mt-8 space-y-4" data-catalog-episodes>
      <h2 className="text-lg font-semibold">Episodes</h2>
      <CatalogSeasonPicker
        seasons={seasons}
        value={activeSeason}
        onChange={onSeasonChange}
      />
      <ul className="space-y-3">
        {episodes.map((ep) => {
          const thumbSrc =
            buildImageProxy(ep.thumbnail) ?? stillFallback ?? undefined;
          const runtime = formatEpisodeRuntime(ep.runtimeMinutes);
          const airDate = formatAirDate(ep.released);
          const resumeKey = catalogSeriesEpisodeResumeKey(
            accountKey,
            tmdbId,
            ep.season,
            ep.episode
          );
          const resumeSec = resumeKey ? (vodResumeSec[resumeKey] ?? 0) : 0;
          const progressPct = catalogEpisodeProgressPct(
            resumeSec,
            ep.runtimeMinutes
          );
          const showProgress =
            progressPct != null && resumeSec >= CONTINUE_PROGRESS_MIN_SEC;

          return (
            <li
              key={`${ep.season}-${ep.episode}`}
              data-catalog-episode-row
              className="card overflow-hidden"
            >
              <div className="flex flex-col sm:flex-row gap-0 sm:gap-4">
                <div className="relative shrink-0 w-full sm:w-52 md:w-60 aspect-video sm:aspect-video bg-(--bg-3)">
                  {thumbSrc ? (
                    /* eslint-disable-next-line @next/next/no-img-element */
                    <img
                      src={thumbSrc}
                      alt=""
                      className="size-full object-cover"
                      loading="lazy"
                    />
                  ) : (
                    <div className="size-full bg-gradient-to-br from-(--bg-2) to-(--bg-3)" />
                  )}
                  <span className="absolute left-2 top-2 rounded-md bg-black/70 px-2 py-0.5 text-xs font-semibold text-white">
                    E{ep.episode}
                  </span>
                  {showProgress ? (
                    <div className="absolute inset-x-0 bottom-0 h-1 bg-black/40">
                      <div
                        className="h-full bg-(--brand)"
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  ) : null}
                </div>
                <div className="flex flex-1 flex-col gap-2 p-4 sm:py-3 sm:pr-4 min-w-0">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-base leading-snug">
                        {ep.title || `Episode ${ep.episode}`}
                      </p>
                      <p className="text-xs text-(--text-dim) mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
                        <span>
                          Season {ep.season} · Episode {ep.episode}
                        </span>
                        {runtime ? <span>{runtime}</span> : null}
                        {airDate ? <span>{airDate}</span> : null}
                      </p>
                    </div>
                    <button
                      type="button"
                      data-tv-card-root
                      disabled={playDisabled}
                      onClick={() => onPlayEpisode(ep.episode)}
                      className={cn(
                        "inline-flex items-center justify-center gap-2 min-h-10 px-4 rounded-xl btn-brand text-sm font-medium shrink-0",
                        playingEpisode === ep.episode && "opacity-90"
                      )}
                    >
                      <Play className="size-4 fill-white" aria-hidden />
                      Play
                    </button>
                  </div>
                  {ep.overview ? (
                    <p className="text-sm text-(--text-dim) leading-relaxed line-clamp-2">
                      {ep.overview}
                    </p>
                  ) : null}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}