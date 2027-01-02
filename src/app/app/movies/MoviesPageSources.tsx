"use client";

import { SourcesCatalogBrowseLazy } from "@/components/sources/SourcesCatalogBrowseLazy";
import type { CatalogSourcesShelvesPayload } from "@/lib/sources-home-initial";
import type { SourcesHomePersonalPayload } from "@/lib/sources-home-personal-types";

export function MoviesPageSources({
  initialPersonal,
  initialMovieShelves,
}: {
  initialPersonal?: SourcesHomePersonalPayload;
  initialMovieShelves?: CatalogSourcesShelvesPayload;
}) {
  return (
    <SourcesCatalogBrowseLazy
      kind="movie"
      initialPersonal={initialPersonal}
      initialShelves={initialMovieShelves}
    />
  );
}