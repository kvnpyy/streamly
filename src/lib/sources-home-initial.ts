import "server-only";

import { auth } from "@/auth";
import { pickCatalogBillboardSlides } from "@/lib/catalog-billboard";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { buildCatalogSourcesShelves } from "@/lib/stream-sources/catalog-browse";
import { catalogHeroPreloadFromUrl } from "@/lib/catalog-hero-image";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";

export type CatalogSourcesShelvesPayload = {
  trending: CatalogSourcesBrowseItem[];
  top: CatalogSourcesBrowseItem[];
  genreShelves: Array<{ genre: string; items: CatalogSourcesBrowseItem[] }>;
};

function toShelfItemsForHero(
  items: CatalogSourcesBrowseItem[]
): import("@/components/MediaShelf").MediaShelfItem[] {
  return items.map((item) => ({
    id: item.imdbId as unknown as number,
    href: `/app/movies/${item.imdbId}`,
    poster: item.poster,
    title: item.title,
    subtitle: item.year,
    rating: item.rating,
  }));
}

export function catalogHeroPreloadHrefFromShelves(
  shelves: CatalogSourcesShelvesPayload
): string | undefined {
  return catalogHeroPreloadFromShelves(shelves)?.href;
}

export function catalogHeroPreloadFromShelves(
  shelves: CatalogSourcesShelvesPayload
):
  | { href: string; imageSrcSet: string; imageSizes: string }
  | undefined {
  const slides = pickCatalogBillboardSlides(
    [toShelfItemsForHero(shelves.trending ?? [])],
    { limit: 1 }
  );
  const slide = slides[0];
  if (!slide) return undefined;
  const raw = slide.backdrop ?? slide.poster;
  return catalogHeroPreloadFromUrl(raw);
}

export async function loadSourcesHomeInitial(): Promise<{
  movieShelves: CatalogSourcesShelvesPayload;
  heroPreload: string | undefined;
} | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  const [canUse, sourcesMode] = await Promise.all([
    resolveCanUseStreamSources(session),
    resolveSourcesModeActive(session),
  ]);
  if (!canUse || !sourcesMode) return null;
  const movieShelves = await buildCatalogSourcesShelves("movie", "US");
  return {
    movieShelves,
    heroPreload: catalogHeroPreloadFromShelves(movieShelves)?.href,
  };
}