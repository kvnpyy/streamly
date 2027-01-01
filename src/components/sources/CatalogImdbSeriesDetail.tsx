"use client";

import { CatalogDetailHero } from "@/components/catalog/CatalogDetailHero";
import { CatalogSeasonPicker } from "@/components/catalog/CatalogSeasonPicker";
import { PlayFromSourceMenu } from "@/components/sources/PlayFromSourceMenu";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import {
  resolveCatalogStreamPlayback,
  type PlayFromChoice,
} from "@/lib/stream-source-playback-client";
import { useVodCatalogMetadata } from "@/hooks/use-vod-catalog-metadata";
import { useAuth } from "@/store/auth";
import { usePlayer } from "@/store/player";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { buildImageProxy } from "@/lib/xtream";
import { useMemo, useState } from "react";

function formatEpisodeRuntime(minutes?: number | null): string | null {
  if (minutes == null || !Number.isFinite(minutes) || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h}h ${m}m`;
  if (h > 0) return `${h}h`;
  return `${m}m`;
}

export function CatalogImdbSeriesDetail({ imdbId }: { imdbId: string }) {
  const creds = useAuth((s) => s.creds);
  const { play } = usePlayer();
  const access = useSourcesAccessState();
  const useAdminResolveApi = useStreamlyAdmin().data === true;
  const [playError, setPlayError] = useState<string | null>(null);
  const [playingLabel, setPlayingLabel] = useState<string | null>(null);
  const [season, setSeason] = useState<string | null>(null);

  const catalogMeta = useVodCatalogMetadata({
    kind: "series",
    imdbId,
    enabled: true,
  });

  const meta = catalogMeta.data;
  const seasons = useMemo(() => {
    const eps = meta?.episodes ?? [];
    const set = new Set(eps.map((e) => e.season));
    return [...set].sort((a, b) => a - b).map(String);
  }, [meta?.episodes]);

  const activeSeason = season ?? seasons[0] ?? "1";
  const seasonEpisodes = useMemo(() => {
    const s = Number(activeSeason);
    return (meta?.episodes ?? [])
      .filter((e) => e.season === s)
      .sort((a, b) => a.episode - b.episode);
  }, [meta?.episodes, activeSeason]);

  async function runPlay(episode: number, pick: PlayFromChoice) {
    setPlayError(null);
    if (!access.ready) return;
    if (!meta?.imdbId) return;
    const result = await resolveCatalogStreamPlayback(
      null,
      {
        kind: "series",
        imdbId: meta.imdbId,
        season: Number(activeSeason),
        episode,
      },
      {
        accessReady: access.ready,
        canUseSources: access.canUseSources,
        iptvFallbackEnabled: access.iptvFallbackEnabled,
                      sourcesMode: access.sourcesMode,
        useAdminResolveApi,
        creds,
        pick,
      }
    );
    if (!result.ok) {
      setPlayError(result.message);
      return;
    }
    setPlayingLabel(result.source.sourceLabel ?? null);
    play({
      kind: "series",
      id: 0,
      streamId: episode,
      title: meta.name ?? "Series",
      subtitle: `S${activeSeason} · E${episode}`,
      poster: meta.poster ?? undefined,
      url: result.source.url,
      sourceLabel: result.source.sourceLabel,
      embedPlayback: result.source.embedPlayback,
      playbackFallbacks: result.source.playbackFallbacks,
    });
  }

  if (catalogMeta.isLoading) {
    return <p className="text-sm text-(--text-dim)">Loading…</p>;
  }
  if (!meta) {
    return (
      <div className="card p-8 text-center text-(--text-dim)">
        <p>Could not load this series from the catalog.</p>
        <Link
          href="/app/series"
          className="text-(--brand-2) hover:underline mt-4 inline-block"
        >
          Back to TV shows
        </Link>
      </div>
    );
  }

  return (
    <CatalogDetailHero
      fullBleed
      title={meta.name ?? "Series"}
      backdrop={meta.background}
      poster={meta.poster}
      year={meta.year}
      rating={meta.rating}
      genres={meta.genres}
      synopsis={meta.synopsis}
      backLink={
        <Link
          href="/app/series"
          className="inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text)"
        >
          <ArrowLeft className="size-4" /> TV Shows
        </Link>
      }
      actions={
        playError ? (
          <p className="text-sm text-(--danger)" role="alert">
            {playError}
          </p>
        ) : playingLabel ? (
          <p className="text-xs text-(--text-muted)">Now playing: {playingLabel}</p>
        ) : null
      }
      belowFold={
        <div className="space-y-4" data-catalog-episodes>
          <h2 className="text-lg font-semibold">Episodes</h2>
          <CatalogSeasonPicker
            seasons={seasons}
            value={activeSeason}
            onChange={setSeason}
          />
          <ul className="space-y-2">
            {seasonEpisodes.map((ep) => {
              const thumb =
                buildImageProxy(ep.thumbnail || meta.poster) ?? undefined;
              const runtime = formatEpisodeRuntime(ep.runtimeMinutes);
              return (
                <li
                  key={`${ep.season}-${ep.episode}`}
                  data-catalog-episode-row
                  className="card p-3 sm:p-4 flex flex-wrap sm:flex-nowrap items-center gap-3 sm:gap-4"
                >
                  <div className="shrink-0 w-28 sm:w-36 aspect-video rounded-lg overflow-hidden bg-(--bg-3) border border-white/5">
                    {thumb ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img
                        src={thumb}
                        alt=""
                        className="size-full object-cover"
                        loading="lazy"
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="font-medium text-sm sm:text-base">
                      {ep.title ? ep.title : `Episode ${ep.episode}`}
                    </p>
                    <p className="text-xs text-(--text-dim) mt-0.5">
                      S{activeSeason} · E{ep.episode}
                      {runtime ? ` · ${runtime}` : ""}
                    </p>
                  </div>
                  <PlayFromSourceMenu
                    disabled={!access.ready}
                    sources={access.grantedSources}
                    currentLabel={playingLabel}
                    playLabel="Play"
                    onPlay={(pick) => void runPlay(ep.episode, pick)}
                  />
                </li>
              );
            })}
          </ul>
        </div>
      }
    />
  );
}