"use client";

import { CatalogImdbDetailLayout } from "@/components/sources/CatalogImdbDetailLayout";
import { CatalogSourcesEpisodeList } from "@/components/sources/CatalogSourcesEpisodeList";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import { catalogSeriesStreamId } from "@/lib/catalog-sources-resume";
import { airedEpisodes } from "@/lib/vod-metadata/episode-aired";
import { lockedSeriesSeason } from "@/lib/series-episodes";
import { recordCatalogSourcesPlayback } from "@/lib/catalog-sources-playback-recent";
import { resolveCatalogStreamPlayback } from "@/lib/stream-source-playback-client";
import { useVodCatalogMetadata } from "@/hooks/use-vod-catalog-metadata";
import { useAuth } from "@/store/auth";
import { usePrefs } from "@/store/preferences";
import { usePlayer } from "@/store/player";
import { ArrowLeft, Play } from "lucide-react";
import Link from "next/link";
import { useMemo, useState } from "react";

export function CatalogImdbSeriesDetail({ imdbId }: { imdbId: string }) {
  const creds = useAuth((s) => s.creds);
  const { play } = usePlayer();
  const access = useSourcesAccessState();
  const useAdminResolveApi = useStreamlyAdmin().data === true;
  const { isFavorite, toggleFavorite } = usePrefs();
  const [playError, setPlayError] = useState<string | null>(null);
  const [playingLabel, setPlayingLabel] = useState<string | null>(null);
  const [playingEpisode, setPlayingEpisode] = useState<number | null>(null);
  const [season, setSeason] = useState<string | null>(null);

  const catalogMeta = useVodCatalogMetadata({
    kind: "series",
    imdbId,
    enabled: true,
  });

  const meta = catalogMeta.data;
  const favoriteId = Number(meta?.tmdbId) || 0;
  const fav = favoriteId > 0 && isFavorite("series", favoriteId);

  const seasons = useMemo(() => {
    const eps = airedEpisodes(meta?.episodes);
    const set = new Set(eps.map((e) => e.season));
    const sorted = [...set].sort((a, b) => a - b);
    const regular = sorted.filter((n) => n > 0);
    return (regular.length ? regular : sorted).map(String);
  }, [meta?.episodes]);

  const activeSeason =
    lockedSeriesSeason(seasons, season, seasons[0] ?? null) ?? seasons[0] ?? "1";

  const seasonEpisodes = useMemo(() => {
    const s = Number(activeSeason);
    return airedEpisodes(meta?.episodes)
      .filter((e) => e.season === s)
      .sort((a, b) => a.episode - b.episode);
  }, [meta?.episodes, activeSeason]);

  async function runPlay(episode: number) {
    setPlayError(null);
    if (!access.ready) return;
    if (!meta?.imdbId) return;
    const result = await resolveCatalogStreamPlayback(
      null,
      {
        kind: "series",
        imdbId: meta.imdbId,
        tmdbId: meta.tmdbId,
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
        pick: { type: "auto" },
      }
    );
    if (!result.ok) {
      setPlayError(result.message);
      return;
    }
    setPlayingEpisode(episode);
    setPlayingLabel(result.source.sourceLabel ?? null);
    const tmdbNum = Number(meta.tmdbId) || 0;
    const source = {
      kind: "series" as const,
      id: tmdbNum,
      streamId: catalogSeriesStreamId(Number(activeSeason), episode),
      title: meta.name ?? "Series",
      subtitle: `S${activeSeason} · E${episode}`,
      poster: meta.poster ?? undefined,
      url: result.source.url,
      tmdbId: meta.tmdbId ?? undefined,
      catalogImdbId: meta.imdbId,
      catalogTmdbId: meta.tmdbId ?? undefined,
      catalogSeason: Number(activeSeason),
      catalogEpisode: episode,
      sourceLabel: result.source.sourceLabel,
      embedPlayback: result.source.embedPlayback,
      embedProxyUrl: result.source.embedProxyUrl,
      embedSandbox: result.source.embedSandbox,
      catalogProviderServers: result.source.catalogProviderServers,
      catalogProviderIndex: result.source.catalogProviderIndex,
      playbackFallbacks: result.source.playbackFallbacks,
    };
    play(source);
    recordCatalogSourcesPlayback(source);
  }

  if (catalogMeta.isLoading) {
    return <p className="text-sm text-(--text-dim)">Loading…</p>;
  }
  if (!meta?.matched) {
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

  const firstEp = seasonEpisodes[0]?.episode;

  return (
    <CatalogImdbDetailLayout
      meta={meta}
      mediaType="tv"
      listBackHref="/app/series"
      backLink={
        <Link
          href="/app/series"
          className="inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text)"
        >
          <ArrowLeft className="size-4" /> TV Shows
        </Link>
      }
      myList={{ active: fav }}
      onToggleMyList={() => {
        if (!meta.name || favoriteId <= 0) return;
        toggleFavorite({
          kind: "series",
          id: favoriteId,
          name: meta.name,
          icon: meta.poster ?? undefined,
          meta: { imdbId: meta.imdbId ?? imdbId },
        });
      }}
      playAction={
        firstEp != null ? (
          <button
            type="button"
            data-tv-card-root
            disabled={!access.ready}
            onClick={() => void runPlay(firstEp)}
            className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-5 rounded-xl btn-brand font-medium text-sm"
          >
            <Play className="size-4 fill-white" aria-hidden />
            Play S{activeSeason} E{firstEp}
          </button>
        ) : null
      }
      playError={playError}
      playingLabel={playingLabel}
      episodes={
        <CatalogSourcesEpisodeList
          imdbId={imdbId}
          tmdbId={meta.tmdbId}
          seriesBackdrop={meta.background}
          seriesPoster={meta.poster}
          seasons={seasons}
          activeSeason={activeSeason}
          onSeasonChange={setSeason}
          episodes={seasonEpisodes}
          onPlayEpisode={(ep) => void runPlay(ep)}
          playDisabled={!access.ready}
          playingEpisode={playingEpisode}
        />
      }
    />
  );
}