"use client";

import {
  cn,
  formatTime,
  normalizeContainerExt,
  parsePositiveRouteId,
  vodContainerUiHint,
} from "@/lib/utils";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { proxiedCssBackground } from "@/lib/image-proxy";
import {
  findSeriesResumeTarget,
  markSeriesEpisodeUnwatched,
  markSeriesEpisodeWatched,
  parseEpisodeDurationSec,
  parseRecentEpisodeMeta,
  seriesEpisodeRecentMeta,
  seriesEpisodeResumeKey,
  seriesEpisodeWatchState,
  seriesSeasonResumeKeys,
  seriesSeasonWatchedWrites,
} from "@/lib/continue-watching";
import { MY_LIST_LABEL } from "@/lib/my-list";
import { buildImageProxy, buildSeriesEpisodePlayUrl, xtream } from "@/lib/xtream";
import { resolveSeriesEpisodePlayUrl } from "@/lib/vod-format-probe";
import { inferVodContainerExtFromProxyUrl, warmVodTranscodePlay } from "@/lib/vod-transcode-url";
import { lockedSeriesSeason, resolveSeriesListFocus, seriesBrowseFocusStorageKey, sortSeriesEpisodes } from "@/lib/series-episodes";
import { seriesExternalIds } from "@/lib/tmdb-episode-titles";
import { useSeriesEpisodeTitles } from "@/hooks/use-series-episode-titles";
import type { SeriesEpisode } from "@/lib/xtream-types";
import { useAuth } from "@/store/auth";
import { usePlayer, type PlayerPlaylist } from "@/store/player";
import { browseAccountKey, usePrefs } from "@/store/preferences";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { catalogKeys } from "@/lib/catalog-queries";
import type { SeriesCatalogBundle } from "@/lib/vod-catalog-bundle";
import { CastGallery } from "@/components/CastGallery";
import { SimilarTitlesShelf } from "@/components/SimilarTitlesShelf";
import { VirtualEpisodeList } from "@/components/VirtualEpisodeList";
import { GenreChips } from "@/components/GenreChips";
import { seriesCategoryPreviewQueryOptions } from "@/lib/catalog-items-search";
import { pickSimilarSeries } from "@/lib/similar-titles";
import {
  ArrowLeft,
  Check,
  CheckCheck,
  CheckCircle2,
  Circle,
  Heart,
  Play,
  Star,
} from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { VodNextEpisodeCard } from "@/components/VodNextEpisodeCard";
import { useVodCatalogMetadata } from "@/hooks/use-vod-catalog-metadata";
import { CatalogImdbSeriesDetail } from "@/components/sources/CatalogImdbSeriesDetail";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import { resolveCatalogStreamPlayback, type PlayFromChoice } from "@/lib/stream-source-playback-client";
import { PlayFromSourceMenu } from "@/components/sources/PlayFromSourceMenu";
import { playFromPickerSources } from "@/lib/stream-sources/play-from-visibility";
import { parseCatalogImdbRouteId } from "@/lib/vod-metadata/match-id";
import {
  displayEpisodeTitle,
  lookupEpisodeTitle,
  type EpisodeTitleCatalog,
} from "@/lib/tmdb-episode-titles";
import {
  isSeriesDetailMobileViewport,
  seriesDetailMobileViewportServerSnapshot,
  subscribeSeriesDetailMobile,
} from "@/lib/series-detail-viewport";
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";

function SeriesDetailSkeleton() {
  return (
    <div className="space-y-6">
      <div className="skeleton h-8 w-32 rounded-lg" />
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 md:col-span-4 lg:col-span-3">
          <div className="skeleton aspect-[2/3] rounded-2xl" />
        </div>
        <div className="col-span-12 md:col-span-8 lg:col-span-9 space-y-3">
          <div className="skeleton h-8 w-2/3" />
          <div className="skeleton h-4 w-1/3" />
          <div className="skeleton h-4 w-full" />
          <div className="skeleton h-4 w-3/4" />
        </div>
      </div>
    </div>
  );
}

export default function SeriesDetail() {
  const params = useParams<{ id: string }>();
  const access = useSourcesAccessState();
  const imdbRoute = parseCatalogImdbRouteId(params.id);
  if (imdbRoute && !access.ready) {
    return <p className="text-sm text-(--text-dim)">Loading…</p>;
  }
  if (imdbRoute && access.sourcesMode) {
    return <CatalogImdbSeriesDetail imdbId={imdbRoute} />;
  }
  return <IptvSeriesDetail routeId={params.id} />;
}

function IptvSeriesDetail({ routeId }: { routeId: string }) {
  const seriesId = parsePositiveRouteId(routeId);
  const creds = useAuth((s) => s.creds);
  const { play } = usePlayer();
  const tvBrowser = useTvBrowser();
  const {
    isFavorite,
    toggleFavorite,
    addRecent,
    vodResumeSec,
    saveVodResume,
    clearVodResume,
    hideAdult,
    parentalUnlocked,
    recents,
    seriesBrowseFocus,
    rememberSeriesFocus,
    saveVodResumeMany,
    clearVodResumeMany,
  } = usePrefs();
  const [imgErr, setImgErr] = useState(false);
  const accountKey = useMemo(
    () => (creds ? browseAccountKey(creds) : ""),
    [creds]
  );

  const info = useQuery({
    queryKey: ["series-info", creds?.server, creds?.username, seriesId],
    queryFn: ({ signal }) => xtream.seriesInfo(creds!, seriesId!, signal),
    enabled: Boolean(creds && seriesId != null),
    retry: 2,
    retryDelay: (n) => Math.min(1000 * 2 ** n, 8000),
  });

  const categoryId =
    info.data?.info?.category_id != null
      ? String(info.data.info.category_id)
      : undefined;

  const categoryPreview = useQuery(
    seriesCategoryPreviewQueryOptions(
      creds!,
      categoryId,
      Boolean(creds && seriesId != null && info.data && categoryId)
    )
  );

  const similarSeries = useMemo(() => {
    const meta = info.data?.info;
    if (!meta || seriesId == null) return [];
    return pickSimilarSeries(
      categoryPreview.data?.items,
      seriesId,
      meta.genre,
      { hideAdult, parentalUnlocked }
    );
  }, [
    info.data,
    categoryPreview.data?.items,
    seriesId,
    hideAdult,
    parentalUnlocked,
  ]);

  const seasons = useMemo(() => {
    if (!info.data) return [] as string[];
    return Object.keys(info.data.episodes || {}).sort(
      (a, b) => parseInt(a, 10) - parseInt(b, 10)
    );
  }, [info.data]);

  const showInfo = info.data?.info;
  const externalIds = seriesExternalIds(showInfo ?? null);
  const episodeTitleFor = useSeriesEpisodeTitles({
    title: showInfo?.name,
    year: showInfo?.releaseDate || showInfo?.release_date,
    tmdbId: externalIds.tmdbId,
    imdbId: externalIds.imdbId,
    seasons,
    seriesName: showInfo?.name,
  });

  const [watchedToggles, setWatchedToggles] = useState<Record<string, boolean>>(
    {}
  );
  const [manualSeason, setManualSeason] = useState<string | null>(null);

  /** All seasons in order — used for next/previous episode in the player (like live channel flip). */
  const orderedEpisodes = useMemo(() => {
    const data = info.data;
    if (!data?.episodes) return [] as { season: string; ep: SeriesEpisode }[];
    const seasonKeys = Object.keys(data.episodes).sort(
      (a, b) => parseInt(a, 10) - parseInt(b, 10)
    );
    const out: { season: string; ep: SeriesEpisode }[] = [];
    for (const season of seasonKeys) {
      const sorted = sortSeriesEpisodes(data.episodes[season] || []);
      for (const ep of sorted) out.push({ season, ep });
    }
    return out;
  }, [info.data]);

  const resumeTarget = useMemo(() => {
    if (!accountKey || seriesId == null || orderedEpisodes.length === 0) {
      return null;
    }
    return findSeriesResumeTarget(
      accountKey,
      seriesId,
      orderedEpisodes,
      vodResumeSec
    );
  }, [accountKey, seriesId, orderedEpisodes, vodResumeSec]);

  const resumeSeasonNum =
    resumeTarget != null ? parseInt(resumeTarget.season, 10) : null;
  const resumeEpisodeNum =
    resumeTarget != null
      ? parseInt(String(resumeTarget.episode.episode_num), 10)
      : null;

  const catalogMeta = useVodCatalogMetadata({
    kind: "series",
    title: showInfo?.name,
    year: showInfo?.releaseDate || showInfo?.release_date,
    imdbId: externalIds.imdbId,
    tmdbId: externalIds.tmdbId,
    resumeSeason: resumeSeasonNum,
    resumeEpisode: resumeEpisodeNum,
    enabled: Boolean(showInfo?.name && seriesId != null),
  });

  const queryClient = useQueryClient();
  const cachedSeriesTitle = useMemo(() => {
    if (!creds || seriesId == null) return null;
    const bundle = queryClient.getQueryData<SeriesCatalogBundle>(
      catalogKeys.seriesCatalog(creds)
    );
    const hit = bundle?.streams?.find((s) => s.series_id === seriesId);
    return hit?.name?.trim() || null;
  }, [queryClient, creds, seriesId]);
  const failedSeriesMeta = useVodCatalogMetadata({
    kind: "series",
    title: cachedSeriesTitle,
    enabled: Boolean(
      cachedSeriesTitle && seriesId != null && (info.isError || !info.data)
    ),
  });

  const access = useSourcesAccessState();
  const canUseSources = access.canUseSources;
  const [playError, setPlayError] = useState<string | null>(null);
  const useAdminResolveApi = useStreamlyAdmin().data === true;

  const catalogEpisodeCatalog = useMemo((): EpisodeTitleCatalog | undefined => {
    const eps = catalogMeta.data?.episodes;
    if (!eps?.length) return undefined;
    const out: EpisodeTitleCatalog = {};
    for (const row of eps) {
      const sk = String(row.season);
      const ek = String(row.episode);
      out[sk] ??= {};
      out[sk][ek] = row.title;
    }
    return out;
  }, [catalogMeta.data?.episodes]);

  const episodeDisplayTitle = useCallback(
    (season: string, episodeNum: string | number, providerTitle: string) => {
      const catalogTitle = lookupEpisodeTitle(
        catalogEpisodeCatalog,
        season,
        episodeNum
      );
      return displayEpisodeTitle({
        providerTitle,
        catalogTitle,
        seriesName: showInfo?.name,
      });
    },
    [catalogEpisodeCatalog, showInfo?.name]
  );

  const episodeTitleResolved = useCallback(
    (season: string, episodeNum: string | number, providerTitle: string) => {
      const enriched = episodeDisplayTitle(season, episodeNum, providerTitle);
      if (enriched !== providerTitle) return enriched;
      return episodeTitleFor(season, episodeNum, providerTitle);
    },
    [episodeDisplayTitle, episodeTitleFor]
  );

  const resumeStreamId = resumeTarget
    ? parseInt(resumeTarget.episode.id, 10)
    : null;

  const seasonsWithProgress = useMemo(() => {
    if (!accountKey || seriesId == null) return new Set<string>();
    const out = new Set<string>();
    for (const { season, ep } of orderedEpisodes) {
      const watch = seriesEpisodeWatchState(
        accountKey,
        seriesId,
        ep,
        vodResumeSec
      );
      if (watch.status === "in_progress") out.add(season);
    }
    return out;
  }, [accountKey, seriesId, orderedEpisodes, vodResumeSec]);

  const focusKey =
    accountKey && seriesId != null
      ? seriesBrowseFocusStorageKey(accountKey, seriesId)
      : null;
  const storedFocus = focusKey ? seriesBrowseFocus[focusKey] : undefined;
  const recentMeta = useMemo(() => {
    if (seriesId == null) return null;
    const recent = recents.find(
      (item) => item.kind === "series" && item.id === seriesId
    );
    return parseRecentEpisodeMeta(recent?.meta);
  }, [recents, seriesId]);

  const activeSeason = useMemo(() => {
    return resolveSeriesListFocus({
      seasons,
      manualSeason,
      storedSeason: storedFocus?.season ?? null,
      recentSeason: recentMeta?.season ?? null,
      resumeSeason: resumeTarget?.season ?? null,
    });
  }, [seasons, manualSeason, storedFocus?.season, recentMeta?.season, resumeTarget]);

  const focusEpisodeId = useMemo(() => {
    if (!activeSeason) return null;
    if (storedFocus?.season === activeSeason && storedFocus.episodeId) {
      return storedFocus.episodeId;
    }
    if (
      recentMeta?.season === activeSeason &&
      recentMeta.episodeStreamId > 0
    ) {
      return String(recentMeta.episodeStreamId);
    }
    if (resumeTarget?.season === activeSeason) {
      return resumeTarget.episode.id;
    }
    return null;
  }, [activeSeason, storedFocus, recentMeta, resumeTarget]);

  const seriesDetailMobile = useSyncExternalStore(
    subscribeSeriesDetailMobile,
    isSeriesDetailMobileViewport,
    seriesDetailMobileViewportServerSnapshot
  );

  useEffect(() => {
    if (!activeSeason || seriesDetailMobile) return;
    document
      .querySelector(`[data-season-tab="${CSS.escape(activeSeason)}"]`)
      ?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [activeSeason, seriesDetailMobile]);

  const rememberFocus = useCallback(
    (season: string, episodeId = "") => {
      if (!focusKey) return;
      rememberSeriesFocus(focusKey, {
        season,
        episodeId,
        at: Date.now(),
      });
    },
    [focusKey, rememberSeriesFocus]
  );

  const activeSeasonEpisodes = useMemo(() => {
    if (!activeSeason) return [] as SeriesEpisode[];
    return orderedEpisodes
      .filter(({ season }) => season === activeSeason)
      .map(({ ep }) => ep);
  }, [activeSeason, orderedEpisodes]);

  const resumeEpisodeIndex = useMemo(() => {
    if (seriesDetailMobile || !focusEpisodeId) return -1;
    return activeSeasonEpisodes.findIndex(
      (item) => String(item.id) === focusEpisodeId
    );
  }, [seriesDetailMobile, focusEpisodeId, activeSeasonEpisodes]);

  const episodePlaylist = useMemo((): PlayerPlaylist | null => {
    if (!creds || seriesId == null) return null;
    const data = info.data;
    if (!data || orderedEpisodes.length === 0) return null;
    const show = data.info;
    if (!show?.name) return null;
    const items = orderedEpisodes.slice(0, 500).map(({ season, ep }) => {
      const playUrl = buildSeriesEpisodePlayUrl(creds, ep);
      const ext = inferVodContainerExtFromProxyUrl(
        playUrl,
        ep.container_extension || "mkv"
      );
      const durationSec = parseEpisodeDurationSec(ep);
      return {
        kind: "series" as const,
        id: seriesId,
        streamId: parseInt(ep.id, 10),
        title: show.name,
        subtitle: `S${season} · E${ep.episode_num} — ${episodeTitleResolved(season, ep.episode_num, ep.title)}`,
        poster: buildImageProxy(ep.info?.movie_image || show.cover),
        url: playUrl,
        containerExt: ext,
        ...(durationSec > 1 ? { durationSec } : {}),
      };
    });
    return { kind: "series", items };
  }, [info.data, orderedEpisodes, seriesId, creds, episodeTitleResolved]);

  const [seriesPick, setSeriesPick] = useState<PlayFromChoice>({ type: "auto" });
  const playEpisode = useCallback(
    (season: string, ep: SeriesEpisode, pick: PlayFromChoice = seriesPick) => {
      const show = info.data?.info;
      if (!creds || seriesId == null || !show?.name) return;
      void (async () => {
        const { proxyUrl, containerExt } = await resolveSeriesEpisodePlayUrl(
          creds,
          ep
        );
        warmVodTranscodePlay(proxyUrl, { compatMse: tvBrowser });
        const durationSec = parseEpisodeDurationSec(ep);
        const base = {
          kind: "series" as const,
          id: seriesId,
          streamId: parseInt(ep.id, 10),
          title: show.name,
          subtitle: `S${season} · E${ep.episode_num} — ${episodeTitleResolved(season, ep.episode_num, ep.title)}`,
          poster: buildImageProxy(ep.info?.movie_image || show.cover),
          url: proxyUrl,
          containerExt,
          ...(durationSec > 1 ? { durationSec } : {}),
        };
        setPlayError(null);
        if (!access.ready) return;
        const resolved = await resolveCatalogStreamPlayback(
          base,
          {
            kind: "series",
            imdbId: catalogMeta.data?.imdbId ?? externalIds.imdbId,
            season: parseInt(season, 10),
            episode: parseInt(String(ep.episode_num), 10),
          },
          {
            accessReady: access.ready,
            canUseSources,
            iptvFallbackEnabled: access.iptvFallbackEnabled,
                      sourcesMode: access.sourcesMode,
            useAdminResolveApi,
            creds,
            pick,
          }
        );
        if (!resolved.ok) {
          setPlayError(resolved.message);
          return;
        }
        play(
          resolved.source,
          episodePlaylist ? { playlist: episodePlaylist } : undefined
        );
        addRecent({
          kind: "series",
          id: seriesId,
          name: show.name,
          icon: show.cover,
          meta: seriesEpisodeRecentMeta(season, ep),
        });
        rememberFocus(season, String(ep.id));
      })();
    },
    [
      creds,
      seriesId,
      info.data,
      play,
      episodePlaylist,
      addRecent,
      tvBrowser,
      episodeTitleResolved,
      rememberFocus,
      catalogMeta.data?.imdbId,
      externalIds.imdbId,
      canUseSources,
      useAdminResolveApi,
      access.ready,
      access.iptvFallbackEnabled,
      access.sourcesMode,
      seriesPick,
    ]
  );

  const toggleEpisodeWatched = useCallback(
    (ep: SeriesEpisode) => {
      if (!accountKey || seriesId == null) return;
      const locked = lockedSeriesSeason(seasons, manualSeason, activeSeason);
      if (locked) setManualSeason(locked);
      const key = seriesEpisodeResumeKey(accountKey, seriesId, ep);
      if (!key) return;
      const watch = seriesEpisodeWatchState(
        accountKey,
        seriesId,
        ep,
        vodResumeSec
      );
      const currentlyWatched =
        watchedToggles[key] ?? watch.status === "completed";
      if (currentlyWatched) {
        markSeriesEpisodeUnwatched(accountKey, seriesId, ep, clearVodResume);
        setWatchedToggles((prev) => ({ ...prev, [key]: false }));
      } else {
        markSeriesEpisodeWatched(accountKey, seriesId, ep, saveVodResume);
        setWatchedToggles((prev) => ({ ...prev, [key]: true }));
      }
    },
    [
      accountKey,
      seriesId,
      seasons,
      manualSeason,
      activeSeason,
      vodResumeSec,
      watchedToggles,
      saveVodResume,
      clearVodResume,
    ]
  );

  const seasonWatchedCount = useMemo(() => {
    if (!accountKey || seriesId == null) return 0;
    let n = 0;
    for (const ep of activeSeasonEpisodes) {
      const key = seriesEpisodeResumeKey(accountKey, seriesId, ep);
      const watch = seriesEpisodeWatchState(
        accountKey,
        seriesId,
        ep,
        vodResumeSec
      );
      const watched =
        (key != null ? watchedToggles[key] : undefined) ??
        watch.status === "completed";
      if (watched) n += 1;
    }
    return n;
  }, [accountKey, seriesId, activeSeasonEpisodes, vodResumeSec, watchedToggles]);

  const markActiveSeasonWatched = useCallback(
    (watched: boolean) => {
      if (!accountKey || seriesId == null || !activeSeason) return;
      setManualSeason(activeSeason);
      rememberFocus(activeSeason, focusEpisodeId ?? "");
      if (watched) {
        const writes = seriesSeasonWatchedWrites(
          accountKey,
          seriesId,
          activeSeasonEpisodes
        );
        saveVodResumeMany(writes);
        setWatchedToggles((prev) => {
          const next = { ...prev };
          for (const write of writes) next[write.storageKey] = true;
          return next;
        });
        return;
      }
      const keys = seriesSeasonResumeKeys(
        accountKey,
        seriesId,
        activeSeasonEpisodes
      );
      clearVodResumeMany(keys);
      setWatchedToggles((prev) => {
        const next = { ...prev };
        for (const key of keys) next[key] = false;
        return next;
      });
    },
    [
      accountKey,
      seriesId,
      activeSeason,
      activeSeasonEpisodes,
      rememberFocus,
      focusEpisodeId,
      saveVodResumeMany,
      clearVodResumeMany,
    ]
  );

  if (!creds) {
    return <SeriesDetailSkeleton />;
  }

  if (seriesId == null) {
    return (
      <div className="card p-10 text-center text-(--text-dim)">
        <p className="text-(--text)">That series link is invalid.</p>
        <Link
          href="/app/search"
          className="inline-block mt-4 text-(--brand-2) hover:underline"
        >
          Back to search
        </Link>
      </div>
    );
  }

  if (info.isLoading) {
    return <SeriesDetailSkeleton />;
  }

  if (info.isError || !info.data) {
    const hint =
      info.error instanceof Error ? info.error.message : "";
    return (
      <div className="card p-10 text-center text-(--text-dim) max-w-lg mx-auto space-y-4">
        <p className="text-(--text)">
          Couldn&apos;t load this series from your provider.
        </p>
        {hint ? (
          <p className="text-xs text-(--text-muted) break-words">{hint}</p>
        ) : null}
        <p className="text-sm text-(--text-dim)">
          Your provider didn&apos;t return this series. You can still play it from an embed source if one is available.
        </p>
        {failedSeriesMeta.data?.imdbId && canUseSources ? (
          <div className="flex justify-center">
            <PlayFromSourceMenu
              disabled={!access.ready}
              sources={playFromPickerSources(access.sourcesMode, access.grantedSources)}
              playLabel="Play embed"
              onPlay={(pick) => {
                void (async () => {
                  const resolved = await resolveCatalogStreamPlayback(
                    null,
                    {
                      kind: "series",
                      imdbId: failedSeriesMeta.data?.imdbId ?? null,
                      season: 1,
                      episode: 1,
                    },
                    {
                      accessReady: access.ready,
                      canUseSources,
                      iptvFallbackEnabled: access.iptvFallbackEnabled,
                      sourcesMode: access.sourcesMode,
                      useAdminResolveApi,
                      creds,
                      pick: pick.type === "auto" ? { type: "source", sourceId: access.grantedSources[0]?.id ?? "" } : pick,
                    }
                  );
                  if (!resolved.ok) {
                    setPlayError(resolved.message);
                    return;
                  }
                  play(resolved.source);
                })();
              }}
            />
          </div>
        ) : null}
        {playError ? (
          <p className="text-sm text-(--danger)" role="alert">{playError}</p>
        ) : null}
        <div className="flex flex-wrap justify-center gap-3">
          <button
            type="button"
            onClick={() => void info.refetch()}
            className="btn-brand px-4 py-2 rounded-xl text-sm font-medium text-white"
          >
            Try again
          </button>
          <Link
            href="/app/search"
            className="inline-flex items-center px-4 py-2 rounded-xl border border-(--line) text-sm hover:bg-(--bg-3)"
          >
            Search
          </Link>
        </div>
      </div>
    );
  }

  const meta = info.data.info;
  if (!meta?.name) {
    return (
      <div className="card p-10 text-center text-(--text-dim) max-w-lg mx-auto space-y-4">
        <p className="text-(--text)">
          This series (ID {seriesId}) has no usable title from your provider.
        </p>
        <button
          type="button"
          onClick={() => void info.refetch()}
          className="btn-brand px-4 py-2 rounded-xl text-sm font-medium text-white"
        >
          Reload
        </button>
        <Link href="/app/series" className="block text-(--brand-2) hover:underline">
          Back to series
        </Link>
      </div>
    );
  }
  const fav = isFavorite("series", seriesId);
  const enriched = catalogMeta.data;
  const coverArt = enriched?.poster || meta.cover;
  const backdrop = enriched?.background || meta.backdrop_path?.[0];
  const displayPlot = enriched?.synopsis || meta.plot;
  const displayRating =
    enriched?.rating && parseFloat(enriched.rating) > 0
      ? enriched.rating
      : meta.rating;

  return (
    <div data-iptv-series-detail>
      {backdrop && (
        <div className="absolute inset-x-0 top-[60px] -z-10 h-[420px] overflow-hidden pointer-events-none hidden md:block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={buildImageProxy(backdrop)}
            alt=""
            className="size-full object-cover opacity-25"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-transparent via-(--bg-0)/70 to-(--bg-0)" />
        </div>
      )}

      <Link
        href="/app/series"
        className="inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text) mb-6"
      >
        <ArrowLeft className="size-4" /> Back to series
      </Link>

      <div className="grid grid-cols-12 gap-6">
        <div
          className="hidden md:block col-span-12 md:col-span-4 lg:col-span-3"
          data-iptv-series-poster
        >
          <div className="card overflow-hidden">
            <div className="aspect-[2/3] bg-(--bg-3) relative">
              {!imgErr && coverArt ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={buildImageProxy(coverArt)}
                  alt={meta.name}
                  onError={() => setImgErr(true)}
                  className="size-full object-cover"
                />
              ) : (
                <div className="size-full grid place-items-center text-(--text-muted) text-sm">
                  No poster
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="col-span-12 md:col-span-8 lg:col-span-9 min-w-0">
          {backdrop && coverArt ? (
            <div
              className="md:hidden relative mb-4 -mx-4 sm:mx-0 rounded-2xl overflow-hidden border border-(--line)"
              data-iptv-series-mobile-hero
            >
              <div className="relative h-32 bg-(--bg-3)">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={buildImageProxy(backdrop || coverArt)}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-(--bg-0) via-(--bg-0)/55 to-black/25" />
              </div>
            </div>
          ) : null}
          <h1
            data-series-detail-title
            className="max-md:text-2xl text-3xl sm:text-4xl font-semibold tracking-tight"
          >
            {meta.name}
          </h1>

          <div className="flex flex-wrap items-center gap-2 mt-3 text-sm text-(--text-dim)">
            {(meta.releaseDate || meta.release_date) && (
              <span>{(meta.releaseDate || meta.release_date)?.slice(0, 4)}</span>
            )}
            {meta.episode_run_time && (
              <span className="chip">{meta.episode_run_time} min ep</span>
            )}
            {displayRating && parseFloat(displayRating) > 0 && (
              <span className="chip flex items-center gap-1.5 text-amber-300">
                <Star className="size-3.5 fill-amber-300" /> {displayRating}
              </span>
            )}
            {enriched?.matched ? (
              <span className="chip text-(--text-dim)">Catalog</span>
            ) : null}
          </div>

          <GenreChips
            genre={
              enriched?.genres?.length
                ? enriched.genres.join(", ")
                : meta.genre
            }
            className="mt-3"
          />

          {displayPlot ? (
            <p
              data-series-detail-description
              className="text-(--text) mt-5 leading-relaxed max-w-3xl max-md:line-clamp-3 max-md:mt-3"
            >
              {displayPlot}
            </p>
          ) : null}

          {enriched?.nextEpisode ? (
            <VodNextEpisodeCard
              episode={enriched.nextEpisode}
              onPlay={() => {
                const next = enriched.nextEpisode!;
                const match = orderedEpisodes.find(
                  ({ season, ep }) =>
                    parseInt(season, 10) === next.season &&
                    parseInt(String(ep.episode_num), 10) === next.episode
                );
                if (match) playEpisode(match.season, match.ep);
              }}
            />
          ) : null}

          <dl className="hidden md:grid grid-cols-2 gap-x-6 gap-y-2 mt-6 text-sm max-w-xl">
            {meta.director && <Row label="Director" value={meta.director} />}
          </dl>

          <div className="hidden md:block">
            <CastGallery
              tmdbId={enriched?.tmdbId ?? externalIds.tmdbId}
              title={meta.name}
              year={(meta.releaseDate || meta.release_date)?.slice(0, 4)}
              mediaType="tv"
              fallbackNames={meta.cast}
            />
          </div>

          <div className="mt-4 md:mt-7 flex flex-wrap items-center gap-2">
            {orderedEpisodes.length > 0 && (
              <PlayFromSourceMenu
                disabled={!access.ready}
                sources={playFromPickerSources(access.sourcesMode, canUseSources ? access.grantedSources : [])}
                playLabel={
                  resumeTarget
                    ? `Continue S${resumeTarget.season} · E${resumeTarget.episode.episode_num}`
                    : orderedEpisodes[0]
                      ? `Play S${orderedEpisodes[0].season} · E${orderedEpisodes[0].ep.episode_num}`
                      : "Play"
                }
                onPlay={(pick) => {
                  setSeriesPick(pick);
                  const target =
                    resumeTarget ??
                    ({
                      season: orderedEpisodes[0]!.season,
                      episode: orderedEpisodes[0]!.ep,
                      resumeSec: 0,
                    } as const);
                  playEpisode(target.season, target.episode, pick);
                }}
              />
            )}
            {playError ? (
              <p className="basis-full text-sm text-(--danger)" role="alert">
                {playError}
              </p>
            ) : null}
            <button
              type="button"
              onClick={() =>
                toggleFavorite({
                  kind: "series",
                  id: seriesId,
                  name: meta.name,
                  icon: meta.cover,
                })
              }
              className={
                "inline-flex items-center gap-2 h-11 px-4 rounded-xl border transition-colors text-sm " +
                (fav
                  ? "bg-(--danger)/15 border-(--danger)/30 text-(--danger)"
                  : "bg-white/5 border-white/10 text-(--text) hover:bg-white/10")
              }
            >
              <Heart className={"size-4 " + (fav ? "fill-current" : "")} />
              {fav ? `In ${MY_LIST_LABEL}` : `Add to ${MY_LIST_LABEL}`}
            </button>
          </div>
        </div>
      </div>

      {/* Seasons + Episodes */}
      <div className="mt-4 md:mt-10">
        <div
          data-iptv-series-season-picker
          className="flex items-center gap-2 overflow-x-auto pb-2 mb-3"
        >
          {seasons.map((s) => {
            const seasonDone =
              accountKey &&
              seriesId != null &&
              (info.data?.episodes?.[s]?.length ?? 0) > 0 &&
              (info.data?.episodes?.[s] ?? []).every((ep) => {
                const key = seriesEpisodeResumeKey(accountKey, seriesId, ep);
                const watch = seriesEpisodeWatchState(
                  accountKey,
                  seriesId,
                  ep,
                  vodResumeSec
                );
                return (
                  ((key != null ? watchedToggles[key] : undefined) ??
                    watch.status === "completed") === true
                );
              });
            return (
            <button
              key={s}
              type="button"
              data-season-tab={s}
              onClick={() => {
                setManualSeason(s);
                rememberFocus(
                  s,
                  s === activeSeason ? (focusEpisodeId ?? "") : ""
                );
              }}
              className={cn(
                "h-9 px-4 rounded-xl text-sm whitespace-nowrap transition-colors",
                activeSeason === s
                  ? "btn-brand"
                  : "bg-(--bg-2) text-(--text-dim) hover:text-(--text) hover:bg-(--bg-3) border border-(--line)"
              )}
            >
              <span className="inline-flex items-center gap-1.5">
                Season {s}
                {seasonDone && (
                  <Check className="size-3.5 text-emerald-200" strokeWidth={2.5} aria-hidden />
                )}
                {seasonsWithProgress.has(s) && activeSeason !== s && !seasonDone && (
                  <span
                    className="size-1.5 rounded-full bg-(--danger)"
                    aria-label="In progress"
                  />
                )}
              </span>
            </button>
            );
          })}
        </div>

        {activeSeason && activeSeasonEpisodes.length > 0 && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-(--line) bg-gradient-to-r from-(--bg-2) to-(--bg-3)/80 px-4 py-3 shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]">
            <div className="min-w-0">
              <p className="text-sm font-medium text-(--text)">
                Season {activeSeason}
                <span className="ml-2 text-xs font-normal text-(--text-dim)">
                  {seasonWatchedCount} of {activeSeasonEpisodes.length} watched
                </span>
              </p>
              <div
                className="mt-2 h-1.5 w-44 max-w-full overflow-hidden rounded-full bg-white/10"
                aria-hidden
              >
                <div
                  className="h-full rounded-full bg-emerald-400 transition-[width] duration-300"
                  style={{
                    width: `${Math.round(
                      (seasonWatchedCount / activeSeasonEpisodes.length) * 100
                    )}%`,
                  }}
                />
              </div>
            </div>
            {seasonWatchedCount < activeSeasonEpisodes.length ? (
              <button
                type="button"
                onClick={() => markActiveSeasonWatched(true)}
                className="inline-flex h-10 items-center gap-2 rounded-xl bg-emerald-500/15 px-3.5 text-sm font-medium text-emerald-100 border border-emerald-400/35 hover:bg-emerald-500/25 transition-colors"
              >
                <CheckCheck className="size-4" />
                Mark season watched
              </button>
            ) : (
              <button
                type="button"
                onClick={() => markActiveSeasonWatched(false)}
                className="inline-flex h-10 items-center gap-2 rounded-xl border border-(--line) bg-(--bg-2) px-3.5 text-sm text-(--text-dim) hover:text-(--text) hover:bg-(--bg-3) transition-colors"
              >
                <Circle className="size-4" />
                Mark season unwatched
              </button>
            )}
          </div>
        )}

        <VirtualEpisodeList
          items={activeSeasonEpisodes}
          itemKey={(ep) => `${ep.id}-${ep.episode_num}`}
          scrollToIndex={resumeEpisodeIndex}
          scrollFocusIntoView={!seriesDetailMobile}
          renderItem={(ep) => {
            const extHint = vodContainerUiHint(ep.container_extension);
            const extLabel = normalizeContainerExt(ep.container_extension);
            const playUrl = buildSeriesEpisodePlayUrl(creds!, ep);
            const watch =
              accountKey && seriesId != null
                ? seriesEpisodeWatchState(
                    accountKey,
                    seriesId,
                    ep,
                    vodResumeSec
                  )
                : null;
            const epStreamId = parseInt(ep.id, 10);
            const resumeKey =
              accountKey && seriesId != null
                ? seriesEpisodeResumeKey(accountKey, seriesId, ep)
                : null;
            const isWatched =
              (resumeKey != null ? watchedToggles[resumeKey] : undefined) ??
              watch?.status === "completed";
            const isResumeEpisode =
              !isWatched &&
              resumeStreamId != null &&
              Number.isFinite(epStreamId) &&
              epStreamId === resumeStreamId;
            const isLastOpened =
              !isResumeEpisode &&
              focusEpisodeId != null &&
              String(ep.id) === focusEpisodeId;
            const showProgress =
              !isWatched &&
              watch?.progressPct != null &&
              watch.progressPct > 0;
            const remainingSec =
              watch &&
              watch.durationSec > 0 &&
              watch.status === "in_progress" &&
              !isWatched
                ? Math.max(0, watch.durationSec - watch.resumeSec)
                : null;
            const warmTranscode = () => {
              warmVodTranscodePlay(playUrl, { compatMse: tvBrowser });
            };
            const canToggleWatched = Boolean(accountKey && seriesId != null && resumeKey);
            return (
              <div
                key={`${ep.id}-${ep.episode_num}`}
                className={cn(
                  "w-full text-left card p-3 flex items-center gap-4 hover:border-(--line-2) hover:bg-(--bg-3) transition-colors group",
                  isResumeEpisode &&
                    "border-(--brand)/55 bg-(--brand)/10 ring-2 ring-(--brand)/30 border-l-4 border-l-(--brand)",
                  isLastOpened &&
                    !isResumeEpisode &&
                    "border-(--brand)/35 bg-(--brand)/5 border-l-4 border-l-(--brand)/80",
                  isWatched &&
                    !isResumeEpisode &&
                    !isLastOpened &&
                    "border-l-4 border-l-emerald-500/70"
                )}
              >
                <button
                  type="button"
                  onFocus={warmTranscode}
                  onMouseEnter={warmTranscode}
                  onClick={() => playEpisode(activeSeason!, ep)}
                  className="size-20 sm:size-28 shrink-0 rounded-lg overflow-hidden bg-(--bg-3) relative"
                >
                  {/* CSS background-image: silently skips broken URLs, no red-box indicator.
                      Falls back to series cover when the episode has no dedicated image. */}
                  {(() => {
                    const epBg = proxiedCssBackground(
                      ep.info?.movie_image || meta.cover
                    );
                    return epBg ? (
                      <div
                        className="absolute inset-0"
                        style={{
                          backgroundImage: epBg,
                          backgroundSize: ep.info?.movie_image ? "cover" : "contain",
                          backgroundPosition: "center",
                          backgroundRepeat: "no-repeat",
                        }}
                      />
                    ) : null;
                  })()}
                  {isWatched && (
                    <>
                      <div
                        className="absolute inset-0 bg-black/30 pointer-events-none"
                        aria-hidden
                      />
                      <div className="absolute top-1.5 left-1.5 z-10 inline-flex items-center gap-1 rounded-md bg-emerald-500/90 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white shadow-sm">
                        <Check className="size-3" strokeWidth={2.5} />
                        Done
                      </div>
                    </>
                  )}
                  {isResumeEpisode && (
                    <div className="absolute inset-x-0 top-0 z-10 bg-gradient-to-b from-(--brand)/95 via-(--brand)/80 to-transparent px-2 pt-1.5 pb-5 pointer-events-none">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-white drop-shadow-sm">
                        Continue here
                      </span>
                    </div>
                  )}
                  <div className="absolute inset-0 grid place-items-center bg-black/0 group-hover:bg-black/35 transition-colors pointer-events-none">
                    <div className="size-9 rounded-full btn-brand grid place-items-center opacity-0 group-hover:opacity-100 transition-opacity">
                      <Play className="size-4 fill-white" />
                    </div>
                  </div>
                  {showProgress && (
                    <div
                      className="absolute bottom-0 left-0 right-0 z-10 h-2 bg-black/50 pointer-events-none"
                      aria-hidden
                    >
                      <div
                        className={cn(
                          "h-full transition-[width] duration-300 shadow-[0_0_8px_rgba(0,0,0,0.35)]",
                          isWatched
                            ? "bg-emerald-400"
                            : isResumeEpisode
                              ? "bg-(--brand)"
                              : "bg-(--danger)"
                        )}
                        style={{ width: `${watch!.progressPct}%` }}
                      />
                    </div>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => playEpisode(activeSeason!, ep)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-2 flex-wrap">
                    <div className="text-sm text-(--text-muted)">
                      Episode {ep.episode_num}
                    </div>
                    {isResumeEpisode && (
                      <span className="text-xs font-bold uppercase tracking-wide px-2.5 py-1 rounded-lg bg-(--brand) text-white shadow-[0_0_12px_rgba(124,92,255,0.45)]">
                        Continue watching
                      </span>
                    )}
                    {isWatched && !isResumeEpisode && !isLastOpened && (
                      <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md border border-emerald-500/45 text-emerald-100 bg-emerald-500/20">
                        Watched
                      </span>
                    )}
                    {isLastOpened && (
                      <span className="text-[11px] font-semibold uppercase tracking-wide px-2 py-0.5 rounded-md border border-(--brand)/45 text-white bg-(--brand)/25">
                        {isWatched ? "Last watched" : "Last opened"}
                      </span>
                    )}
                    <span
                      className={cn(
                        "text-[10px] font-medium uppercase tracking-wide px-1.5 py-0.5 rounded-md border shrink-0 tabular-nums",
                        extHint === "risky" &&
                          "border-amber-500/45 text-amber-100/95 bg-amber-500/12",
                        extHint === "mp4" &&
                          "border-(--line) text-(--text-muted) bg-(--bg-3)",
                        extHint === "other" &&
                          "border-(--line) text-(--text-muted) bg-(--bg-3)"
                      )}
                      title={
                        extHint === "risky"
                          ? "This container type often won't play inside a web browser. Native IPTV apps or VLC usually work."
                          : extHint === "mp4"
                            ? "MP4 is most likely to play in your browser; codec still depends on the file."
                            : "Playback in the browser depends on the codecs inside the file."
                      }
                    >
                      {extLabel}
                    </span>
                  </div>
                  <div className="font-medium text-(--text) truncate">
                    {activeSeason
                      ? episodeTitleResolved(activeSeason, ep.episode_num, ep.title)
                      : ep.title}
                  </div>
                  {isResumeEpisode &&
                    remainingSec != null &&
                    remainingSec > 0 && (
                      <div className="text-xs text-(--brand) font-semibold mt-0.5 tabular-nums sm:hidden">
                        {formatTime(remainingSec)} left
                        {watch?.progressPct != null
                          ? ` · ${watch.progressPct}% watched`
                          : ""}
                      </div>
                    )}
                  {ep.info?.plot && (
                    <div className="text-xs text-(--text-dim) line-clamp-2 mt-1">
                      {ep.info.plot}
                    </div>
                  )}
                </button>
                <div className="shrink-0 hidden sm:flex flex-col items-end gap-0.5 text-xs tabular-nums">
                  {ep.info?.duration && (
                    <span className="text-(--text-muted)">{ep.info.duration}</span>
                  )}
                  {isResumeEpisode && remainingSec != null && remainingSec > 0 && (
                    <span className="text-(--brand) font-semibold">
                      {formatTime(remainingSec)} left
                    </span>
                  )}
                </div>
                {canToggleWatched && (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      toggleEpisodeWatched(ep);
                    }}
                    aria-pressed={isWatched}
                    className={cn(
                      "relative z-20 shrink-0 size-10 rounded-xl border grid place-items-center transition-colors",
                      isWatched
                        ? "border-emerald-500/45 bg-emerald-500/15 text-emerald-200 hover:bg-emerald-500/25"
                        : "border-(--line) bg-(--bg-2) text-(--text-muted) hover:text-(--text) hover:bg-(--bg-3)"
                    )}
                    title={isWatched ? "Mark as unwatched" : "Mark as watched"}
                    aria-label={
                      isWatched ? "Mark episode as unwatched" : "Mark episode as watched"
                    }
                  >
                    {isWatched ? (
                      <CheckCircle2 className="size-5 fill-emerald-400/90" />
                    ) : (
                      <Circle className="size-5" />
                    )}
                  </button>
                )}
              </div>
            );
          }}
        />
      </div>

      <div className="md:hidden mt-8 space-y-6">
        {meta.director ? (
          <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-sm max-w-xl">
            <Row label="Director" value={meta.director} />
          </dl>
        ) : null}
        <CastGallery
          tmdbId={enriched?.tmdbId ?? externalIds.tmdbId}
          title={meta.name}
          year={(meta.releaseDate || meta.release_date)?.slice(0, 4)}
          mediaType="tv"
          fallbackNames={meta.cast}
        />
      </div>

      <div className="mt-12">
        <SimilarTitlesShelf titles={similarSeries} kind="series" />
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-(--text-muted)">{label}</dt>
      <dd className="text-(--text) truncate">{value}</dd>
    </>
  );
}
