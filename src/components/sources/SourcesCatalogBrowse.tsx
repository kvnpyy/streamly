"use client";

import { MediaCard } from "@/components/MediaCard";
import { MediaShelf } from "@/components/MediaShelf";
import { SectionHeader } from "@/components/SectionHeader";
import { useCatalogBrowseSearch } from "@/lib/catalog-browse-search-context";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { pickCatalogBillboardSlides } from "@/lib/catalog-billboard";
import { CatalogBillboardHero } from "@/components/catalog/CatalogBillboardHero";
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

export function SourcesCatalogBrowse({ kind }: { kind: VodCatalogKind }) {
  const { qFilter } = useCatalogBrowseSearch();
  const shelves = useQuery({
    queryKey: ["catalog-sources-shelves", kind],
    queryFn: () => fetchShelves(kind),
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

  return (
    <div className="space-y-10">
      {!searching && billboardSlides.length > 0 ? (
        <CatalogBillboardHero slides={billboardSlides} kind={kind} feature />
      ) : null}
      <div>
        <h1 className="text-2xl font-semibold">{title}</h1>
        <p className="text-sm text-(--text-dim) mt-1 max-w-2xl">
          Browsing catalog metadata and your granted sources. Live TV still uses
          your IPTV provider.
        </p>
      </div>

      {searching ? (
        <section>
          <SectionHeader title={`Search: ${qFilter.trim()}`} />
          {search.isLoading ? (
            <p className="text-sm text-(--text-dim)">Searching…</p>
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
      ) : shelves.isLoading ? (
        <p className="text-sm text-(--text-dim)">Loading catalog…</p>
      ) : shelves.isError ? (
        <p className="text-sm text-(--danger)">Could not load catalog shelves.</p>
      ) : (
        <>
          <MediaShelf
            title="Trending this week"
            items={(shelves.data?.trending ?? []).map((item) => ({
              id: item.imdbId as unknown as number,
              href: itemHref(kind, item.imdbId),
              poster: item.poster,
              title: item.title,
              subtitle: item.year,
              rating: item.rating,
            }))}
          />
          <MediaShelf
            title="Top rated"
            items={(shelves.data?.top ?? []).map((item) => ({
              id: item.imdbId as unknown as number,
              href: itemHref(kind, item.imdbId),
              poster: item.poster,
              title: item.title,
              subtitle: item.year,
              rating: item.rating,
            }))}
          />
          {(shelves.data?.genreShelves ?? []).map((row) => (
            <MediaShelf
              key={row.genre}
              title={row.genre}
              items={row.items.map((item) => ({
                id: item.imdbId as unknown as number,
                href: itemHref(kind, item.imdbId),
                poster: item.poster,
                title: item.title,
                subtitle: item.year,
                rating: item.rating,
              }))}
            />
          ))}
        </>
      )}
    </div>
  );
}