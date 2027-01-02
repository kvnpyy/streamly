"use client";

import { MediaCard } from "@/components/MediaCard";
import { MediaShelf } from "@/components/MediaShelf";
import { CatalogBillboardHero } from "@/components/catalog/CatalogBillboardHero";
import { TvFocusRoot } from "@/components/tv/TvFocusRoot";
import { useCatalogBrowseSearch } from "@/lib/catalog-browse-search-context";
import { pickCatalogBillboardSlides } from "@/lib/catalog-billboard";
import { handleTvCatalogSpatialKeyDown } from "@/lib/tv-catalog-spatial-keydown";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { useQuery } from "@tanstack/react-query";
import { CONTINUE_PROGRESS_MIN_SEC } from "@/lib/continue-watching";
import { vodResumeStorageKey } from "@/lib/player-vod-resume";
import { useAuth } from "@/store/auth";
import { browseAccountKey, usePrefs } from "@/store/preferences";
import {
  getClientHomePersonalFlags,
  getCloudPrefsReady,
  subscribeCloudPrefsReady,
  syncServerPersonalPrefsResolved,
} from "@/lib/cloud-prefs-ready";
import type { SourcesHomePersonalPayload } from "@/lib/sources-home-personal-types";
import { CONTINUE_WATCHING_SECTION_MIN_H } from "@/lib/sources-shelf-layout";
import { SourcesPersonalRowPlaceholder } from "@/components/sources/SourcesPersonalRowPlaceholder";
import type { CatalogSourcesShelvesPayload } from "@/lib/sources-home-initial";
import { useDeferredMount } from "@/hooks/use-deferred-mount";
import { useMemo, useRef, useSyncExternalStore } from "react";
import type { MediaShelfItem } from "@/components/MediaShelf";

async function fetchShelves(kind: VodCatalogKind) {
  const res = await fetch(
    `/api/catalog-sources/shelves?kind=${kind}`,
    { cache: "no-store" }
  );
  if (!res.ok) throw new Error("Could not load catalog shelves");
  return res.json() as Promise<{
    trending: CatalogSourcesBrowseItem[];
    top: CatalogSourcesBrowseItem[];
    genreShelves: Array<{ genre: string; items: CatalogSourcesBrowseItem[] }>;
  }>;
}

async function searchCatalog(kind: VodCatalogKind, q: string) {
  const res = await fetch(
    `/api/catalog-sources/search?kind=${kind}&q=${encodeURIComponent(q)}`,
    { cache: "no-store" }
  );
  if (!res.ok) return { items: [] as CatalogSourcesBrowseItem[] };
  return res.json() as Promise<{ items: CatalogSourcesBrowseItem[] }>;
}

function itemHref(kind: VodCatalogKind, imdbId: string) {
  return kind === "movie" ? `/app/movies/${imdbId}` : `/app/series/${imdbId}`;
}

function toShelfItems(kind: VodCatalogKind, items: CatalogSourcesBrowseItem[]) {
  return items.map((item) => ({
    id: item.imdbId as unknown as number,
    href: itemHref(kind, item.imdbId),
    poster: item.poster,
    title: item.title,
    subtitle: item.year,
    rating: item.rating,
  }));
}

function BrowseSkeleton({ title }: { title: string }) {
  return (
    <div className="space-y-8" aria-busy="true">
      <HeroSkeleton />
      <div className="sr-only">{title}</div>
      {Array.from({ length: 3 }).map((_, i) => (
        <RowSkeleton key={i} />
      ))}
    </div>
  );
}

function HeroSkeleton() {
  return (
    <div className="min-h-[56vh] sm:min-h-[70vh] w-full rounded-none sm:rounded-2xl skeleton" />
  );
}

function RowSkeleton() {
  return (
    <div className="space-y-3">
      <div className="h-5 w-36 skeleton" />
      <div className="flex gap-3 overflow-hidden">
        {Array.from({ length: 7 }).map((_, i) => (
          <div
            key={i}
            className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl skeleton"
          />
        ))}
      </div>
    </div>
  );
}

export function SourcesCatalogBrowse({
  kind,
  initialPersonal,
  initialShelves,
}: {
  kind: VodCatalogKind;
  initialPersonal?: SourcesHomePersonalPayload;
  initialShelves?: CatalogSourcesShelvesPayload;
}) {
  const focusRootRef = useRef<HTMLDivElement>(null);
  const creds = useAuth((s) => s.creds);
  const recents = usePrefs((s) => s.recents);
  const vodResumeSec = usePrefs((s) => s.vodResumeSec);
  const accountKey = useMemo(
    () => (creds ? browseAccountKey(creds) : undefined),
    [creds]
  );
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
  const serverPersonal = initialPersonal;
  if (serverPersonal?.resolved) {
    syncServerPersonalPrefsResolved(true);
  }
  const personalKnown =
    (serverPersonal?.resolved === true) || cloudPrefsReady;
  const { qFilter } = useCatalogBrowseSearch();
  const belowFoldReady = useDeferredMount(1_100, 7_000);
  const shelves = useQuery({
    queryKey: ["catalog-sources-shelves", kind],
    queryFn: () => fetchShelves(kind),
    initialData: initialShelves,
    staleTime: 60_000,
  });
  const search = useQuery({
    queryKey: ["catalog-sources-search", kind, qFilter],
    queryFn: () => searchCatalog(kind, qFilter),
    enabled: qFilter.trim().length >= 2,
  });

  const title = kind === "movie" ? "Movies" : "TV Shows";
  const searching = qFilter.trim().length >= 2;

  const shelfItems = useMemo((): MediaShelfItem[] => {
    if (!shelves.data || searching) return [];
    const rows: MediaShelfItem[] = [];
    for (const item of shelves.data.trending) {
      rows.push({
        id: item.imdbId as unknown as number,
        href: itemHref(kind, item.imdbId),
        poster: item.poster,
        title: item.title,
        subtitle: item.year,
        rating: item.rating,
      });
    }
    for (const item of shelves.data.top) {
      rows.push({
        id: item.imdbId as unknown as number,
        href: itemHref(kind, item.imdbId),
        poster: item.poster,
        title: item.title,
        subtitle: item.year,
        rating: item.rating,
      });
    }
    return rows;
  }, [shelves.data, kind, searching]);

  const billboardSlides = useMemo(
    () => pickCatalogBillboardSlides([shelfItems]),
    [shelfItems]
  );

  const effectiveRecents = useMemo(() => {
    if (recents.length > 0) return recents;
    if (serverPersonal?.resolved) return serverPersonal.recents;
    return recents;
  }, [recents, serverPersonal]);

  const effectiveVodResume = useMemo(() => {
    const localKeys = Object.keys(vodResumeSec);
    if (localKeys.length > 0) return vodResumeSec;
    if (serverPersonal?.resolved) return serverPersonal.vodResumeSec;
    return vodResumeSec;
  }, [vodResumeSec, serverPersonal]);

  const continueItems = useMemo(() => {
    const out: MediaShelfItem[] = [];
    for (const r of effectiveRecents) {
      if (r.kind !== kind) continue;
      const rMeta = r.meta as
        | { imdbId?: string; catalogPlaybackStarted?: number }
        | undefined;
      const imdbId = rMeta?.imdbId;
      if (!imdbId?.startsWith("tt")) continue;
      if (kind === "movie") {
        const resumeKey = accountKey
          ? vodResumeStorageKey(accountKey, {
              kind: "movie",
              id: r.id,
              title: r.name,
              url: "",
            })
          : null;
        const sec = resumeKey ? (effectiveVodResume[resumeKey] ?? 0) : 0;
        if (
          !rMeta?.catalogPlaybackStarted &&
          sec < CONTINUE_PROGRESS_MIN_SEC
        ) {
          continue;
        }
      }
      out.push({
        id: r.id,
        href: itemHref(kind, imdbId),
        poster: r.icon,
        title: r.name,
        subtitle: kind === "movie" ? "Resume" : "TV Show",
      });
      if (out.length >= 12) break;
    }
    return out;
  }, [effectiveRecents, kind, effectiveVodResume, accountKey]);

  const continueMovieRowDenied =
    kind === "movie" &&
    ((serverPersonal?.resolved === true &&
      !serverPersonal.hasContinueMovieRow) ||
      (clientPersonal.resolved && !clientPersonal.hasContinueMovieRow));

  const showContinueSection = continueMovieRowDenied
    ? false
    : continueItems.length > 0 || !personalKnown;

  if (shelves.isLoading && !searching) {
    return <BrowseSkeleton title={title} />;
  }

  return (
    <TvFocusRoot>
      <div
        ref={focusRootRef}
        className="space-y-8 relative"
        onKeyDown={(e) => {
          const root = focusRootRef.current;
          if (root) handleTvCatalogSpatialKeyDown(root, e.nativeEvent);
        }}
      >
        {!searching && billboardSlides.length > 0 ? (
          <div className="relative z-0 mb-[-2.75rem] sm:mb-[-3.25rem]">
            <CatalogBillboardHero slides={billboardSlides} kind={kind} feature />
          </div>
        ) : null}

        <div className="relative z-[1] pt-1 scroll-mt-[calc(3.5rem+env(safe-area-inset-top,0px)+0.5rem)]">
          <h1 className="sr-only">{title}</h1>
          {!searching ? (
            <p className="text-sm text-(--text-dim) mb-6 max-w-2xl min-h-[2.5rem]">
              Catalog titles from your granted sources. Live TV still uses your IPTV lineup.
            </p>
          ) : null}

          {searching ? (
            <section data-tv-shelf-row>
              <h2 className="text-lg font-semibold mb-3">{`Search: ${qFilter.trim()}`}</h2>
              {search.isLoading ? (
                <RowSkeleton />
              ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
                  {(search.data?.items ?? []).map((item) => (
                    <MediaCard
                      key={item.imdbId}
                      href={itemHref(kind, item.imdbId)}
                      title={item.title}
                      subtitle={item.year}
                      poster={item.poster}
                      rating={item.rating}
                    />
                  ))}
                </div>
              )}
            </section>
          ) : shelves.isError ? (
            <p className="text-sm text-(--danger)">Could not load catalog shelves.</p>
          ) : (
            <>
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
                      items={continueItems}
                      hoverPreview
                    />
                  ) : (
                    <SourcesPersonalRowPlaceholder />
                  )}
                </section>
              ) : null}
              <section data-tv-shelf-row data-home-section="top-10">
                <MediaShelf
                  eyebrow="Today"
                  title="Top 10"
                  hoverPreview
                  items={toShelfItems(
                    kind,
                    (shelves.data?.trending ?? []).slice(0, 10)
                  ).map((item, i) => ({ ...item, badge: String(i + 1) }))}
                />
              </section>
              <section data-tv-shelf-row>
                <MediaShelf
                  title="Trending this week"
                  hoverPreview
                  items={(shelves.data?.trending ?? []).map((item) => ({
                    id: item.imdbId as unknown as number,
                    href: itemHref(kind, item.imdbId),
                    poster: item.poster,
                    title: item.title,
                    subtitle: item.year,
                    rating: item.rating,
                  }))}
                />
              </section>
              {belowFoldReady ? (
                <section data-tv-shelf-row>
                  <MediaShelf
                    title="Top rated"
                    hoverPreview
                    items={(shelves.data?.top ?? []).map((item) => ({
                      id: item.imdbId as unknown as number,
                      href: itemHref(kind, item.imdbId),
                      poster: item.poster,
                      title: item.title,
                      subtitle: item.year,
                      rating: item.rating,
                    }))}
                  />
                </section>
              ) : null}
              {belowFoldReady
                ? (shelves.data?.genreShelves ?? []).map((row, genreIdx) => (
                <section
                  key={row.genre}
                  data-tv-shelf-row
                  className={genreIdx > 0 ? "[content-visibility:auto] [contain-intrinsic-size:auto_320px]" : undefined}
                >
                  <MediaShelf
                    title={row.genre}
                    hoverPreview
                    items={row.items.map((item) => ({
                      id: item.imdbId as unknown as number,
                      href: itemHref(kind, item.imdbId),
                      poster: item.poster,
                      title: item.title,
                      subtitle: item.year,
                      rating: item.rating,
                    }))}
                  />
                </section>
              ))
                : null}
            </>
          )}
        </div>
      </div>
    </TvFocusRoot>
  );
}