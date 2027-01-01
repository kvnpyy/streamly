import { pickCatalogBillboardSlides } from "@/lib/catalog-billboard";
import { catalogHeroPreloadFromUrl } from "@/lib/catalog-hero-image";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import type { MediaShelfItem } from "@/components/MediaShelf";

export type CatalogHeroShelvesPayload = {
  trending: CatalogSourcesBrowseItem[];
};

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

export function catalogHeroPreloadFromHomeShelves(
  movieShelves: CatalogHeroShelvesPayload,
  seriesShelves?: CatalogHeroShelvesPayload | null
):
  | { href: string; imageSrcSet: string; imageSizes: string }
  | undefined {
  const slides = pickCatalogBillboardSlides(
    [
      toMovieShelfItems(movieShelves.trending ?? []).slice(0, 4),
      toSeriesShelfItems(seriesShelves?.trending ?? []).slice(0, 4),
    ],
    { limit: 1 }
  );
  const slide = slides[0];
  if (!slide) return undefined;
  const raw = slide.backdrop ?? slide.poster;
  return catalogHeroPreloadFromUrl(raw);
}

export function catalogHeroPreloadFromShelves(
  shelves: CatalogHeroShelvesPayload
):
  | { href: string; imageSrcSet: string; imageSizes: string }
  | undefined {
  return catalogHeroPreloadFromHomeShelves(shelves, null);
}