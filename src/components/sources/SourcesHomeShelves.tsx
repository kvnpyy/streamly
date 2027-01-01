"use client";

import { MediaCard } from "@/components/MediaCard";
import { SectionHeader } from "@/components/SectionHeader";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";

async function fetchShelves(kind: VodCatalogKind) {
  const res = await fetch(`/api/catalog-sources/shelves?kind=${kind}`, {
    cache: "no-store",
  });
  if (!res.ok) throw new Error("Could not load catalog shelves");
  return res.json() as Promise<{
    trending: CatalogSourcesBrowseItem[];
    top: CatalogSourcesBrowseItem[];
  }>;
}

function Shelf({
  kind,
  title,
  items,
}: {
  kind: VodCatalogKind;
  title: string;
  items: CatalogSourcesBrowseItem[];
}) {
  if (!items.length) return null;
  const href = kind === "movie" ? "/app/movies" : "/app/series";
  return (
    <section>
      <SectionHeader
        title={title}
        right={
          <Link href={href} className="text-sm text-(--text-dim) hover:text-(--text)">
            See all →
          </Link>
        }
      />
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3">
        {items.slice(0, 12).map((item) => (
          <MediaCard
            key={item.imdbId}
            href={`${href}/${item.imdbId}`}
            title={item.title}
            subtitle={item.year}
            poster={item.poster}
            rating={item.rating}
          />
        ))}
      </div>
    </section>
  );
}

export function SourcesHomeShelves() {
  const movies = useQuery({
    queryKey: ["catalog-sources-shelves", "movie"],
    queryFn: () => fetchShelves("movie"),
  });
  const series = useQuery({
    queryKey: ["catalog-sources-shelves", "series"],
    queryFn: () => fetchShelves("series"),
  });
  return (
    <div className="space-y-10">
      <Shelf kind="movie" title="Movies" items={movies.data?.trending ?? movies.data?.top ?? []} />
      <Shelf kind="series" title="TV Shows" items={series.data?.trending ?? series.data?.top ?? []} />
    </div>
  );
}
