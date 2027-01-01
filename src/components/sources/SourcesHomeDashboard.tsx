"use client";

import { CatalogBillboardHero } from "@/components/catalog/CatalogBillboardHero";
import { ChannelTile } from "@/components/ChannelTile";
import { MediaShelf } from "@/components/MediaShelf";
import { TvFocusRoot } from "@/components/tv/TvFocusRoot";
import { useLiveDiscoveryEpg } from "@/hooks/use-live-discovery-epg";
import { buildHomeHeroSlidePool } from "@/lib/catalog-hero-featured";
import {
  syncServerPersonalPrefsResolved,
} from "@/lib/cloud-prefs-ready";
import {
  catalogSeriesEpisodeResumeKey,
  catalogSeriesStreamId,
} from "@/lib/catalog-sources-resume";
import { CONTINUE_PROGRESS_MIN_SEC } from "@/lib/continue-watching";
import { vodResumeStorageKey } from "@/lib/player-vod-resume";
import { browseAccountKey } from "@/store/preferences";
import { buildHomeLiveChannelList } from "@/lib/home-live-channels";
import {
  buildLiveFlipPlaylist,
  liveStreamToPlayerSource,
} from "@/lib/live-flip-playlist";
import { SourcesTvHomeChrome } from "@/components/tv/SourcesTvHomeChrome";
import { handleTvContentCatalogKeyDown } from "@/lib/tv-living-room-spatial";
import { useLivingRoomHomeLayout } from "@/lib/use-living-room-home-layout";
import { MY_LIST_LABEL } from "@/lib/my-list";
import type {
  CatalogSourcesShelvesPayload,
  SourcesHomeInitialPayload,
} from "@/lib/sources-home-initial";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { looksAdult } from "@/lib/utils";
import type { XtreamCredentials } from "@/lib/xtream-types";
import type { Favorite } from "@/store/preferences";
import type { PlayerPlaylist, PlayerSource } from "@/store/player";
import { usePlayer } from "@/store/player";
import { usePrefs } from "@/store/preferences";
import { useQuery } from "@tanstack/react-query";
import {
  getClientHomePersonalFlags,
  getCloudPrefsReady,
  subscribeCloudPrefsReady,
} from "@/lib/cloud-prefs-ready";
import {
  CONTINUE_WATCHING_SECTION_MIN_H,
  MY_LIST_SECTION_MIN_H,
} from "@/lib/sources-shelf-layout";
import { SourcesPersonalRowPlaceholder } from "@/components/sources/SourcesPersonalRowPlaceholder";
import Link from "next/link";
import { useMemo, useRef, useSyncExternalStore } from "react";

async function fetchShelves(kind: VodCatalogKind): Promise<CatalogSourcesShelvesPayload> {
  const res = await fetch(`/api/catalog-sources/shelves?kind=${kind}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Could not load catalog shelves");
  return res.json() as Promise<CatalogSourcesShelvesPayload>;
}

const TRENDING_SHELF_SECTION_CLASS = "min-h-[340px]";

function TrendingMoviesShelfPlaceholder() {
  return (
    <div className={TRENDING_SHELF_SECTION_CLASS} aria-hidden>
      <div className="flex items-end justify-between mb-3">
        <div className="h-5 w-40 rounded-md skeleton" />
        <div className="h-4 w-14 rounded skeleton" />
      </div>
      <div className="flex gap-3 overflow-hidden pb-2">
        {Array.from({ length: 6 }).map((_, i) => (
          <div
            key={i}
            className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] max-sm:w-[30vw] max-sm:min-w-[6.5rem] max-sm:max-w-[7.25rem] aspect-[2/3] rounded-xl skeleton"
          />
        ))}
      </div>
    </div>
  );
}

function toShelfItems(
  kind: VodCatalogKind,
  items: CatalogSourcesBrowseItem[],
  badgeAt?: number
) {
  const base = kind === "movie" ? "/app/movies" : "/app/series";
  return items.map((item, i) => ({
    id: item.imdbId as unknown as number,
    href: `${base}/${item.imdbId}`,
    poster: item.poster,
    title: item.title,
    subtitle: item.year,
    rating: item.rating,
    badge: badgeAt != null && i < badgeAt ? String(i + 1) : undefined,
  }));
}

function SourcesBrowseSkeleton() {
  return (
    <div className="space-y-8" aria-hidden>
      <div className="min-h-[56vh] sm:min-h-[70vh] rounded-2xl skeleton" />
      <div className={TRENDING_SHELF_SECTION_CLASS}>
        <div className="h-5 w-40 skeleton" />
        <div className="flex gap-3 overflow-hidden">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl skeleton"
            />
          ))}
        </div>
      </div>
    </div>
  );
}

export function SourcesHomeDashboard({
  creds,
  initial,
}: {
  creds?: XtreamCredentials | null;
  initial?: SourcesHomeInitialPayload;
}) {
  const focusRootRef = useRef<HTMLDivElement>(null);
  const livingRoomHome = useLivingRoomHomeLayout();
  const { play } = usePlayer();
  const recents = usePrefs((s) => s.recents);
  const favorites = usePrefs((s) => s.favorites);
  const vodResumeSec = usePrefs((s) => s.vodResumeSec);
  const hideAdult = usePrefs((s) => s.hideAdult);
  const parentalUnlocked = usePrefs((s) => s.parentalUnlocked);
  const isFavorite = usePrefs((s) => s.isFavorite);
  const toggleFavorite = usePrefs((s) => s.toggleFavorite);
  const addRecent = usePrefs((s) => s.addRecent);
  const safe = hideAdult && !parentalUnlocked;
  const cloudPrefsReady = useSyncExternalStore(
    subscribeCloudPrefsReady,
    getCloudPrefsReady,
    () => false
  );
  const clientPersonal = useSyncExternalStore(
    subscribeCloudPrefsReady,
    getClientHomePersonalFlags,
    getClientHomePersonalFlags
  );
  const serverPersonal = initial?.personal;
  if (serverPersonal?.resolved) {
    syncServerPersonalPrefsResolved(true);
  }

  const movies = useQuery({
    queryKey: ["catalog-sources-shelves", "movie"],
    queryFn: () => fetchShelves("movie"),
    initialData: initial?.movieShelves,
    staleTime: 60_000,
  });
  const series = useQuery({
    queryKey: ["catalog-sources-shelves", "series"],
    queryFn: () => fetchShelves("series"),
    initialData: initial?.seriesShelves,
    staleTime: 60_000,
  });

  const loading = movies.isLoading && !movies.data;
  const accountKey = useMemo(
    () => (creds ? browseAccountKey(creds) : ""),
    [creds]
  );

  const heroSlides = useMemo(() => {
    if (!movies.data) return [];
    return buildHomeHeroSlidePool(movies.data, series.data ?? null);
  }, [movies.data, series.data]);

  const effectiveRecents = useMemo(() => {
    if (recents.length > 0) return recents;
    if (serverPersonal?.resolved) return serverPersonal.recents;
    return recents;
  }, [recents, serverPersonal]);

  const effectiveFavorites = useMemo(() => {
    if (favorites.length > 0) return favorites;
    if (serverPersonal?.resolved) return serverPersonal.favorites;
    return favorites;
  }, [favorites, serverPersonal]);

  const effectiveVodResume = useMemo(() => {
    const localKeys = Object.keys(vodResumeSec);
    if (localKeys.length > 0) return vodResumeSec;
    if (serverPersonal?.resolved) return serverPersonal.vodResumeSec;
    return vodResumeSec;
  }, [vodResumeSec, serverPersonal]);

  const personalKnown =
    (serverPersonal?.resolved === true) || cloudPrefsReady;

  const continueItems = useMemo(() => {
    const out: Array<{
      kind: "movie" | "series";
      href: string;
      title: string;
      poster?: string;
      progress?: number;
    }> = [];
    const seenSeriesImdb = new Set<string>();
    for (const r of effectiveRecents) {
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
        const sec = resumeKey ? (effectiveVodResume[resumeKey] ?? 0) : 0;
        const started = (meta?.catalogPlaybackStarted ?? 0) > 0;
        if (!started && sec < CONTINUE_PROGRESS_MIN_SEC) continue;
        out.push({
          kind: "movie",
          href: `/app/movies/${imdbId}`,
          title: r.name,
          poster: r.icon,
          progress: sec,
        });
      }
      if (r.kind === "series") {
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
          sec = resumeKey ? (effectiveVodResume[resumeKey] ?? 0) : 0;
        }
        if (sec > 0 && sec < CONTINUE_PROGRESS_MIN_SEC) continue;
        out.push({
          kind: "series",
          href: `/app/series/${imdbId}`,
          title: r.name,
          poster: r.icon,
          progress: sec > 0 ? sec : undefined,
        });
      }
      if (out.length >= 12) break;
    }
    return out;
  }, [effectiveRecents, effectiveVodResume, accountKey]);

  const myListItems = useMemo(() => {
    return effectiveFavorites
      .filter((f) => f.kind === "movie" || f.kind === "series")
      .slice(0, 12)
      .map((f) => {
        const imdbId = (f.meta as { imdbId?: string } | undefined)?.imdbId;
        const href =
          imdbId && imdbId.startsWith("tt")
            ? f.kind === "movie"
              ? `/app/movies/${imdbId}`
              : `/app/series/${imdbId}`
            : f.kind === "movie"
              ? `/app/movies/${f.id}`
              : `/app/series/${f.id}`;
        return {
          id: f.id,
          href,
          poster: f.icon,
          title: f.name,
          kind: f.kind,
        };
      });
  }, [effectiveFavorites]);

  const continueRowDenied =
    (serverPersonal?.resolved === true && !serverPersonal.hasContinueRow) ||
    (clientPersonal.resolved && !clientPersonal.hasContinueRow);

  const myListRowDenied =
    (serverPersonal?.resolved === true && !serverPersonal.hasMyListRow) ||
    (clientPersonal.resolved && !clientPersonal.hasMyListRow);

  const showContinueSection = continueRowDenied
    ? false
    : continueItems.length > 0 || !personalKnown;

  const showMyListSection = myListRowDenied
    ? false
    : myListItems.length > 0 || !personalKnown;

  const liveChannels = useMemo(() => {
    const list = buildHomeLiveChannelList(effectiveRecents, effectiveFavorites);
    if (!safe) return list.slice(0, 18);
    return list
      .filter((c) => !looksAdult({ name: c.name, is_adult: c.is_adult }))
      .slice(0, 18);
  }, [effectiveRecents, effectiveFavorites, safe]);

  const liveDiscovery = useLiveDiscoveryEpg({
    channels: liveChannels,
    creds,
    recents,
    favorites,
    enabled: Boolean(creds) && liveChannels.length > 0,
    livingRoom: true,
  });

  const nowPlayingByStream = useMemo(() => {
    const map = new Map<number, string>();
    for (const row of liveDiscovery.onNow) {
      map.set(row.stream.stream_id, row.programmeTitle || row.stream.name);
    }
    return map;
  }, [liveDiscovery.onNow]);

  const genreRows = useMemo(() => {
    const out: Array<{
      kind: VodCatalogKind;
      genre: string;
      items: CatalogSourcesBrowseItem[];
    }> = [];
    for (const row of (movies.data?.genreShelves ?? []).slice(0, 2)) {
      out.push({ kind: "movie", genre: row.genre, items: row.items });
    }
    for (const row of (series.data?.genreShelves ?? []).slice(0, 1)) {
      out.push({ kind: "series", genre: row.genre, items: row.items });
    }
    return out;
  }, [movies.data?.genreShelves, series.data?.genreShelves]);

  if (loading) return <SourcesBrowseSkeleton />;

  return (
    <TvFocusRoot>
      <div className="space-y-6 pb-8">
        {livingRoomHome ? <SourcesTvHomeChrome /> : null}
        <div
          ref={focusRootRef}
          className="space-y-8"
          onKeyDown={(e) => {
            const root = focusRootRef.current;
            if (root) handleTvContentCatalogKeyDown(root, e.nativeEvent);
          }}
        >
        {heroSlides.length > 0 ? (
          <div className="relative z-0 mb-6">
            <CatalogBillboardHero
              slides={heroSlides}
              kind="movie"
              feature
              featuredIndex={initial?.heroSlideIndex}
            />
          </div>
        ) : null}

        {showContinueSection ? (
          <section
            data-home-section="continue-watching"
            data-tv-shelf-row
            className={
              continueItems.length > 0 || !personalKnown
                ? CONTINUE_WATCHING_SECTION_MIN_H
                : undefined
            }
          >
            {continueItems.length > 0 ? (
              <MediaShelf
                title="Continue Watching"
                hoverPreview
                items={continueItems.map((item, i) => ({
                  id: i,
                  href: item.href,
                  poster: item.poster,
                  title: item.title,
                  subtitle: item.kind === "movie" ? "Movie" : "TV Show",
                }))}
              />
            ) : (
              <SourcesPersonalRowPlaceholder titleWidth="w-40" />
            )}
          </section>
        ) : null}

        {showMyListSection ? (
          <section
            data-home-section="my-list"
            data-tv-shelf-row
            className={
              myListItems.length > 0 || !personalKnown
                ? MY_LIST_SECTION_MIN_H
                : undefined
            }
          >
            {myListItems.length > 0 ? (
              <MediaShelf
                title={MY_LIST_LABEL}
                seeAllHref="/app/favorites"
                items={myListItems.map((item) => ({
                  id: item.id,
                  href: item.href,
                  poster: item.poster,
                  title: item.title,
                  isFavorite: true,
                  onToggleFavorite: () =>
                    toggleFavorite({
                      kind: item.kind as "movie" | "series",
                      id: item.id,
                      name: item.title,
                      icon: item.poster,
                    }),
                }))}
              />
            ) : (
              <SourcesPersonalRowPlaceholder titleWidth="w-32" />
            )}
          </section>
        ) : null}

        <section
          data-home-section="trending-movies"
          data-tv-shelf-row
          className={TRENDING_SHELF_SECTION_CLASS}
        >
          {(movies.data?.trending?.length ?? 0) > 0 ? (
            <MediaShelf
              title="Trending Movies"
              seeAllHref="/app/movies"
              items={toShelfItems("movie", movies.data?.trending ?? [])}
            />
          ) : (
            <TrendingMoviesShelfPlaceholder />
          )}
        </section>

        <section data-home-section="trending-shows" data-tv-shelf-row>
          <MediaShelf
            title="Trending Shows"
            seeAllHref="/app/series"
            items={toShelfItems("series", series.data?.trending ?? [])}
          />
        </section>

        <section data-home-section="top-10" data-tv-shelf-row>
          <MediaShelf
            eyebrow="Today"
            title="Top 10 on Streamly"
            items={toShelfItems(
              "movie",
              (movies.data?.trending ?? []).slice(0, 10),
              10
            )}
          />
        </section>

        {creds && liveChannels.length > 0 ? (
          <section data-home-section="live-tv" data-tv-shelf-row>
            <LiveTvHomeRow
              creds={creds}
              channels={liveChannels}
              onNow={nowPlayingByStream}
              play={play}
              addRecent={addRecent}
              isFavorite={isFavorite}
              toggleFavorite={toggleFavorite}
            />
          </section>
        ) : null}

        {genreRows.map((row) => (
          <section
            key={`${row.kind}-${row.genre}`}
            data-home-section="genre"
            data-tv-shelf-row
          >
            <MediaShelf
              title={
                row.kind === "movie"
                  ? `${row.genre} Movies`
                  : `${row.genre} Shows`
              }
              items={toShelfItems(row.kind, row.items)}
            />
          </section>
        ))}
        </div>
      </div>
    </TvFocusRoot>
  );
}

function LiveTvHomeRow({
  creds,
  channels,
  onNow,
  play,
  addRecent,
  isFavorite,
  toggleFavorite,
}: {
  creds: XtreamCredentials;
  channels: ReturnType<typeof buildHomeLiveChannelList>;
  onNow: Map<number, string>;
  play: (source: PlayerSource, opts?: { playlist?: PlayerPlaylist }) => void;
  addRecent: (item: Omit<Favorite, "addedAt">) => void;
  isFavorite: (kind: "live", id: number) => boolean;
  toggleFavorite: (item: Omit<Favorite, "addedAt">) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Live TV</h2>
        <Link href="/app/live" className="text-sm text-(--text-dim) hover:text-(--text)">
          Open guide →
        </Link>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x">
        {channels.map((c) => (
          <div key={c.stream_id} className="shrink-0 w-[10.5rem] snap-start" data-tv-card-root tabIndex={0}>
            <ChannelTile
              number={c.num}
              name={c.name}
              icon={c.stream_icon}
              nowPlaying={onNow.get(c.stream_id)}
              isFavorite={isFavorite("live", c.stream_id)}
              onToggleFavorite={() =>
                toggleFavorite({
                  kind: "live",
                  id: c.stream_id,
                  name: c.name,
                  icon: c.stream_icon,
                })
              }
              onClick={() => {
                play(liveStreamToPlayerSource(creds, c), {
                  playlist: buildLiveFlipPlaylist(creds, channels),
                });
                addRecent({
                  kind: "live",
                  id: c.stream_id,
                  name: c.name,
                  icon: c.stream_icon,
                });
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}