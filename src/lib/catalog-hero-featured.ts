import type { CatalogBillboardSlide } from "@/lib/catalog-billboard";
import { pickCatalogBillboardSlides } from "@/lib/catalog-billboard";
import type { MediaShelfItem } from "@/components/MediaShelf";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";

function toMovieShelfItems(items: CatalogSourcesBrowseItem[]): MediaShelfItem[] {
  return items.map((item) => ({
    id: item.imdbId as unknown as number,
    href: `/app/movies/${item.imdbId}`,
    poster: item.poster,
    title: item.title,
    subtitle: item.year,
    rating: item.rating,
  }));
}

function toSeriesShelfItems(items: CatalogSourcesBrowseItem[]): MediaShelfItem[] {
  return items.map((item) => ({
    id: item.imdbId as unknown as number,
    href: `/app/series/${item.imdbId}`,
    poster: item.poster,
    title: item.title,
    subtitle: item.year,
    rating: item.rating,
  }));
}

export function buildHomeHeroSlidePool(
  movieShelves: {
    trending: CatalogSourcesBrowseItem[];
    top: CatalogSourcesBrowseItem[];
  },
  seriesShelves?: {
    trending: CatalogSourcesBrowseItem[];
    top: CatalogSourcesBrowseItem[];
  } | null
): CatalogBillboardSlide[] {
  const pools: MediaShelfItem[][] = [
    toMovieShelfItems(movieShelves.trending ?? []).slice(0, 6),
    toSeriesShelfItems(seriesShelves?.trending ?? []).slice(0, 6),
    toMovieShelfItems(movieShelves.top ?? []).slice(0, 10),
    toSeriesShelfItems(seriesShelves?.top ?? []).slice(0, 10),
  ];
  return pickCatalogBillboardSlides(pools, { limit: 24 });
}

function fnv1a32(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function pickFeaturedHeroIndex(poolLength: number, nonce: string): number {
  if (poolLength <= 0) return 0;
  return fnv1a32(nonce) % poolLength;
}

export function featuredHeroNonceForRequest(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}