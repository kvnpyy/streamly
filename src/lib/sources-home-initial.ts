import "server-only";

import { auth } from "@/auth";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { buildCatalogSourcesShelves } from "@/lib/stream-sources/catalog-browse";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";

export type CatalogSourcesShelvesPayload = {
  trending: CatalogSourcesBrowseItem[];
  top: CatalogSourcesBrowseItem[];
  genreShelves: Array<{ genre: string; items: CatalogSourcesBrowseItem[] }>;
};

export async function loadSourcesHomeInitial(): Promise<{
  movieShelves: CatalogSourcesShelvesPayload;
  seriesShelves: CatalogSourcesShelvesPayload;
} | null> {
  const session = await auth();
  if (!session?.user?.id) return null;
  const [canUse, sourcesMode] = await Promise.all([
    resolveCanUseStreamSources(session),
    resolveSourcesModeActive(session),
  ]);
  if (!canUse || !sourcesMode) return null;
  const [movieShelves, seriesShelves] = await Promise.all([
    buildCatalogSourcesShelves("movie", "US"),
    buildCatalogSourcesShelves("series", "US"),
  ]);
  return { movieShelves, seriesShelves };
}