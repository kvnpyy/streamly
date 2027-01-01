"use client";

import { MediaShelf } from "@/components/MediaShelf";
import type { CatalogSimilarItem } from "@/lib/vod-metadata/types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { buildImageProxy } from "@/lib/xtream";

function imdbShelfNumericId(imdbId: string, index: number): number {
  let h = 0;
  for (let i = 0; i < imdbId.length; i++) {
    h = (h * 31 + imdbId.charCodeAt(i)) | 0;
  }
  return Math.abs(h) || index + 1;
}

type CatalogSimilarImdbShelfProps = {
  items: CatalogSimilarItem[];
  kind: VodCatalogKind;
};

export function CatalogSimilarImdbShelf({
  items,
  kind,
}: CatalogSimilarImdbShelfProps) {
  if (items.length === 0) return null;

  const shelfItems = items.map((t, i) => ({
    id: imdbShelfNumericId(t.imdbId, i),
    href: kind === "movie" ? `/app/movies/${t.imdbId}` : `/app/series/${t.imdbId}`,
    poster: t.poster ? (buildImageProxy(t.poster) ?? t.poster) : undefined,
    title: t.title,
    subtitle: t.year ?? undefined,
    rating: t.rating ?? undefined,
  }));

  return (
    <div data-catalog-more-like-this data-tv-shelf-row className="mt-8">
      <MediaShelf eyebrow="Recommendations" title="More like this" items={shelfItems} />
    </div>
  );
}