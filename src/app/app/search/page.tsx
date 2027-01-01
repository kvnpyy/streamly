"use client";

import { ChannelTile } from "@/components/ChannelTile";
import { VirtualChannelTileGrid } from "@/components/VirtualChannelTileGrid";
import { TvSearchPanel } from "@/components/TvSearchPanel";
import { MediaCard } from "@/components/MediaCard";
import { VirtualMediaCatalogGrid } from "@/components/VirtualMediaCatalogGrid";
import { SectionHeader, SkeletonGrid } from "@/components/SectionHeader";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { useCatalogPlay } from "@/hooks/use-catalog-play";
import { OnAirSearchResults } from "@/components/OnAirSearchResults";
import { useGlobalProgrammeSearch } from "@/hooks/use-global-programme-search";
import { useOnAirSearch } from "@/hooks/use-on-air-search";
import {
  seriesCatalogSearchQueryOptions,
  vodCatalogSearchQueryOptions,
} from "@/lib/catalog-items-search";
import { liveChannelSearchQueryOptions } from "@/lib/live-catalog-search";
import { EMPTY_LIVE_STREAMS } from "@/lib/live-browse-streams";
import { buildLiveChannelIndex } from "@/lib/live-channel-index";
import { isLiveProgrammeSearchEnabled } from "@/lib/live-epg-policy";
import { MIN_SEARCH_QUERY_LEN } from "@/lib/search-normalize";
import { useSlashFocusSearch } from "@/lib/use-slash-focus-search";
import { looksAdult, parsePositiveRouteId } from "@/lib/utils";
import {
  buildLiveFlipPlaylist,
  liveStreamToPlayerSource,
} from "@/lib/live-flip-playlist";
import { useCatalogOnlyBrowse } from "@/hooks/use-catalog-only-browse";
import { useStreamSourcesAccess } from "@/hooks/use-stream-sources-access";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import { useAuth } from "@/store/auth";
import { usePlayer } from "@/store/player";
import { usePrefs } from "@/store/preferences";
import { useQuery } from "@tanstack/react-query";
import { useSearchParams } from "next/navigation";
import { searchResultsTotal } from "@/lib/search-sources-total";
import { SearchCatalogOnlyLiveHint } from "@/app/app/search/SearchCatalogOnlyLiveHint";
import { Suspense, useDeferredValue, useMemo, useRef } from "react";

const MAX_PER_SECTION = 48;

function SearchInner() {
  const sp = useSearchParams();
  const q = sp.get("q") ?? "";
  const tv = useTvBrowser();
  const slashRef = useRef<HTMLInputElement>(null);
  useSlashFocusSearch(slashRef);

  const creds = useAuth((s) => s.creds);
  const catalogOnly = useCatalogOnlyBrowse().active;
  const sourcesMode = useStreamSourcesAccess().data?.sourcesMode === true;
  const iptvSearchEnabled = Boolean(creds);
  const { play } = usePlayer();
  const { playMovie, movieDetailHref, seriesDetailHref } = useCatalogPlay();
  const { isFavorite, toggleFavorite, addRecent, hideAdult, parentalUnlocked } =
    usePrefs();
  const safe = hideAdult && !parentalUnlocked;

  const f = q.trim().toLowerCase();
  const searchEnabled = f.length >= MIN_SEARCH_QUERY_LEN;

  const liveSearch = useQuery(
    liveChannelSearchQueryOptions(
      creds,
      f,
      "all",
      undefined,
      searchEnabled && iptvSearchEnabled,
      safe,
      true
    )
  );
  const vodSearch = useQuery(
    vodCatalogSearchQueryOptions(
      creds,
      f,
      searchEnabled && !sourcesMode && iptvSearchEnabled
    )
  );
  const seriesSearch = useQuery(
    seriesCatalogSearchQueryOptions(
      creds,
      f,
      searchEnabled && !sourcesMode && iptvSearchEnabled
    )
  );

  const catalogMovieSearch = useQuery({
    queryKey: ["catalog-sources-search", "movie", f],
    enabled: sourcesMode && searchEnabled,
    queryFn: async () => {
      const res = await fetch(`/api/catalog-sources/search?kind=movie&q=${encodeURIComponent(f)}`, { cache: "no-store" });
      if (!res.ok) return { items: [] as CatalogSourcesBrowseItem[] };
      return res.json() as Promise<{ items: CatalogSourcesBrowseItem[] }>;
    },
  });
  const catalogSeriesSearch = useQuery({
    queryKey: ["catalog-sources-search", "series", f],
    enabled: sourcesMode && searchEnabled,
    queryFn: async () => {
      const res = await fetch(`/api/catalog-sources/search?kind=series&q=${encodeURIComponent(f)}`, { cache: "no-store" });
      if (!res.ok) return { items: [] as CatalogSourcesBrowseItem[] };
      return res.json() as Promise<{ items: CatalogSourcesBrowseItem[] }>;
    },
  });


  const liveScanPool =
    liveSearch.data?.scanPool ?? liveSearch.data?.matches ?? EMPTY_LIVE_STREAMS;

  const liveChannelIndex = useMemo(() => {
    if (!searchEnabled || !liveScanPool.length) return null;
    return buildLiveChannelIndex(liveScanPool);
  }, [liveScanPool, searchEnabled]);

  const filteredLiveByName = useMemo(() => {
    if (!searchEnabled) return [];
    const matched = liveSearch.data?.matches ?? [];
    const out: typeof matched = [];
    for (const s of matched) {
      if (out.length >= MAX_PER_SECTION) break;
      if (safe && looksAdult({ name: s.name, is_adult: s.is_adult })) continue;
      out.push(s);
    }
    return out;
  }, [liveSearch.data?.matches, safe, searchEnabled]);

  const { liveMatches, programmeScanning, programmeTitles } =
    useGlobalProgrammeSearch(
      creds,
      f,
      filteredLiveByName,
      liveChannelIndex,
      searchEnabled && iptvSearchEnabled && isLiveProgrammeSearchEnabled()
    );

  const onAir = useOnAirSearch(
    creds,
    f,
    "all",
    undefined,
    safe
  );
  const onAirIds = useMemo(() => {
    const ids = new Set<number>();
    for (const match of onAir.data?.matches ?? []) ids.add(match.stream.stream_id);
    return ids;
  }, [onAir.data?.matches]);

  const filteredLive = useMemo(() => {
    if (!searchEnabled) return [];
    const out: typeof liveMatches = [];
    for (const stream of liveMatches) {
      if (onAirIds.has(stream.stream_id)) continue;
      out.push(stream);
      if (out.length >= MAX_PER_SECTION) break;
    }
    return out;
  }, [liveMatches, onAirIds, searchEnabled]);

  const filteredVod = useMemo(() => {
    if (!searchEnabled) return [];
    const rows = vodSearch.data?.items ?? [];
    const out: typeof rows = [];
    for (const s of rows) {
      if (parsePositiveRouteId(s.stream_id) == null) continue;
      if (safe && looksAdult({ name: s.name, is_adult: s.is_adult })) continue;
      out.push(s);
      if (out.length >= MAX_PER_SECTION) break;
    }
    return out;
  }, [vodSearch.data?.items, safe, searchEnabled]);

  const filteredSeries = useMemo(() => {
    if (!searchEnabled) return [];
    const rows = seriesSearch.data?.items ?? [];
    const out: typeof rows = [];
    for (const s of rows) {
      if (parsePositiveRouteId(s.series_id) == null) continue;
      if (safe && looksAdult({ name: s.name })) continue;
      out.push(s);
      if (out.length >= MAX_PER_SECTION) break;
    }
    return out;
  }, [seriesSearch.data?.items, safe, searchEnabled]);

  const deferredLive = useDeferredValue(filteredLive);
  const deferredVod = useDeferredValue(filteredVod);
  const deferredSeries = useDeferredValue(filteredSeries);

  const catalogMovieCount = catalogMovieSearch.data?.items.length ?? 0;
  const catalogSeriesCount = catalogSeriesSearch.data?.items.length ?? 0;

  const catalogLoading =
    searchEnabled &&
    ((iptvSearchEnabled &&
      (liveSearch.isFetching ||
        vodSearch.isFetching ||
        seriesSearch.isFetching)) ||
      (sourcesMode &&
        (catalogMovieSearch.isFetching || catalogSeriesSearch.isFetching)));

  const loading =
    catalogLoading &&
    deferredLive.length +
      deferredVod.length +
      deferredSeries.length +
      catalogMovieCount +
      catalogSeriesCount ===
      0;

  const onAirCount = onAir.data?.matches.length ?? 0;
  const guidePending = searchEnabled && iptvSearchEnabled && onAir.isLoading;

  const total = searchResultsTotal({
    sourcesMode,
    onAirCount,
    live: deferredLive.length,
    vod: deferredVod.length,
    series: deferredSeries.length,
    catalogMovies: catalogMovieCount,
    catalogSeries: catalogSeriesCount,
  });

  return (
    <div className="space-y-3 sm:space-y-5">
      <SectionHeader
        compact
        hideDescriptionOnMobile
        eyebrow="Find anything"
        title="Search"
        description={
          sourcesMode
            ? tv
              ? "Search catalog movies and series. Live channel search needs a linked provider."
              : "Search catalog titles from your granted sources. Live TV search needs an IPTV provider."
            : tv
              ? "Type a show, event, or channel. Matches appear as you search."
              : "Search a show or event to see which channel has it on. Movies and series are here too."
        }
      />

      {tv ? <TvSearchPanel className="scroll-mt-4" /> : null}

      {catalogOnly && f.length >= MIN_SEARCH_QUERY_LEN ? (
        <SearchCatalogOnlyLiveHint />
      ) : null}

      {!f ? (
        <div className="rounded-xl border border-(--line) bg-(--bg-2)/80 px-4 py-6 sm:py-8 text-center text-sm text-(--text-muted)">
          {tv
            ? "Enter a title in the search box above to see matches here."
            : "Type in the search bar at the top of the screen to see matches here."}
        </div>
      ) : f.length < MIN_SEARCH_QUERY_LEN ? (
        <div className="rounded-xl border border-(--line) bg-(--bg-2)/80 px-4 py-6 text-center text-sm text-(--text-muted)">
          Type at least {MIN_SEARCH_QUERY_LEN} characters to search the catalog.
        </div>
      ) : (iptvSearchEnabled &&
          (liveSearch.isError || vodSearch.isError || seriesSearch.isError)) ||
        (sourcesMode &&
          (catalogMovieSearch.isError || catalogSeriesSearch.isError)) ? (
        <div className="space-y-6">
          {creds ? <OnAirSearchResults creds={creds} query={f} /> : null}
          <div className="rounded-xl border border-(--line) bg-(--bg-2)/80 px-4 py-6 text-center text-sm text-(--text-muted) space-y-3">
          <p>Search couldn’t load completely. Check your connection and retry.</p>
          <button
            type="button"
            onClick={() => {
              void liveSearch.refetch();
              void vodSearch.refetch();
              void seriesSearch.refetch();
              if (sourcesMode) {
                void catalogMovieSearch.refetch();
                void catalogSeriesSearch.refetch();
              }
            }}
            className="h-9 px-4 rounded-xl btn-brand text-sm font-medium"
          >
            Retry search
          </button>
          </div>
        </div>
      ) : loading ? (
        <div className="space-y-8" aria-busy="true">
          {guidePending ? (
            <p className="text-xs text-(--text-muted)" role="status">
              Checking the TV guide for what’s on…
            </p>
          ) : null}
          <section>
            <div className="skeleton h-4 w-24 rounded mb-3" />
            <SkeletonGrid count={8} variant="tile" />
          </section>
          <section>
            <div className="skeleton h-4 w-24 rounded mb-3" />
            <SkeletonGrid count={12} />
          </section>
        </div>
      ) : total === 0 && !programmeScanning && !guidePending ? (
        <div className="rounded-xl border border-(--line) bg-(--bg-2)/80 px-4 py-6 sm:py-8 text-center text-sm text-(--text-muted)">
          No results for “{q}”.
        </div>
      ) : (
        <div className="space-y-6 sm:space-y-8 scroll-mt-4">
          {creds ? <OnAirSearchResults creds={creds} query={f} /> : null}
          {creds && (deferredLive.length > 0 || programmeScanning) && (
            <section aria-busy={programmeScanning}>
              <h3 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
                Channels ({deferredLive.length}
                {programmeScanning ? "+" : ""})
                {programmeScanning ? (
                  <span className="normal-case tracking-normal text-(--text-dim) ml-2">
                    scanning programmes…
                  </span>
                ) : null}
              </h3>
              {deferredLive.length > 0 ? (
                <VirtualChannelTileGrid
                  items={deferredLive}
                  itemKey={(c) => c.stream_id}
                  renderItem={(c) => (
                    <ChannelTile
                      number={c.num}
                      name={c.name}
                      icon={c.stream_icon}
                      nowPlaying={programmeTitles.get(c.stream_id)}
                      isFavorite={isFavorite("live", c.stream_id)}
                      onToggleFavorite={() =>
                        toggleFavorite({
                          kind: "live",
                          id: c.stream_id,
                          name: c.name,
                          icon: c.stream_icon,
                          ...(c.direct_source?.trim()
                            ? { meta: { direct_source: c.direct_source.trim() } }
                            : {}),
                        })
                      }
                      onClick={() => {
                        if (!creds) return;
                        play(liveStreamToPlayerSource(creds, c), {
                          playlist: buildLiveFlipPlaylist(creds, deferredLive),
                        });
                        addRecent({
                          kind: "live",
                          id: c.stream_id,
                          name: c.name,
                          icon: c.stream_icon,
                          ...(c.direct_source?.trim()
                            ? { meta: { direct_source: c.direct_source.trim() } }
                            : {}),
                        });
                      }}
                    />
                  )}
                />
              ) : (
                <SkeletonGrid count={6} variant="tile" />
              )}
            </section>
          )}

          {sourcesMode && (catalogMovieSearch.data?.items.length ?? 0) > 0 && (
            <section>
              <h3 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
                Movies ({catalogMovieSearch.data?.items.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {(catalogMovieSearch.data?.items ?? []).map((m) => (
                  <MediaCard
                    key={m.imdbId}
                    href={`/app/movies/${m.imdbId}`}
                    poster={m.poster}
                    title={m.title}
                    subtitle={m.year}
                    rating={m.rating}
                  />
                ))}
              </div>
            </section>
          )}

          {sourcesMode && (catalogSeriesSearch.data?.items.length ?? 0) > 0 && (
            <section>
              <h3 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
                Series ({catalogSeriesSearch.data?.items.length})
              </h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                {(catalogSeriesSearch.data?.items ?? []).map((s) => (
                  <MediaCard
                    key={s.imdbId}
                    href={`/app/series/${s.imdbId}`}
                    poster={s.poster}
                    title={s.title}
                    subtitle={s.year}
                    rating={s.rating}
                  />
                ))}
              </div>
            </section>
          )}

          {!sourcesMode && deferredVod.length > 0 && (
            <section>
              <h3 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
                Movies ({deferredVod.length})
              </h3>
              <VirtualMediaCatalogGrid
                items={deferredVod}
                maxItems={MAX_PER_SECTION}
                revision={f}
                renderItem={(m) => {
                  const href = movieDetailHref(m);
                  return (
                    <MediaCard
                      onClick={() => playMovie(m)}
                      detailHref={href}
                      poster={m.stream_icon}
                      title={m.name}
                      subtitle={m.year}
                      rating={m.rating}
                      isFavorite={isFavorite("movie", m.stream_id)}
                      onToggleFavorite={() =>
                        toggleFavorite({
                          kind: "movie",
                          id: m.stream_id,
                          name: m.name,
                          icon: m.stream_icon,
                        })
                      }
                    />
                  );
                }}
                itemKey={(m) => parsePositiveRouteId(m.stream_id) ?? m.stream_id}
              />
            </section>
          )}

          {!sourcesMode && deferredSeries.length > 0 && (
            <section>
              <h3 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
                Series ({deferredSeries.length})
              </h3>
              <VirtualMediaCatalogGrid
                items={deferredSeries}
                maxItems={MAX_PER_SECTION}
                revision={f}
                renderItem={(s) => {
                  const sid = parsePositiveRouteId(s.series_id)!;
                  const href = seriesDetailHref(s);
                  return (
                    <MediaCard
                      href={href ?? `/app/series/${sid}`}
                      poster={s.cover}
                      title={s.name}
                      subtitle={s.year}
                      rating={s.rating}
                      isFavorite={isFavorite("series", sid)}
                      onToggleFavorite={() =>
                        toggleFavorite({
                          kind: "series",
                          id: sid,
                          name: s.name,
                          icon: s.cover,
                        })
                      }
                    />
                  );
                }}
                itemKey={(s) => parsePositiveRouteId(s.series_id) ?? s.series_id}
              />
            </section>
          )}
        </div>
      )}
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="text-(--text-muted) text-sm">Loading…</div>}>
      <SearchInner />
    </Suspense>
  );
}
