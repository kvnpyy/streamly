"use client";

import { CatalogHoverShelfWrap } from "@/components/catalog/CatalogHoverShelfWrap";
import { HorizontalShelfScroll } from "@/components/HorizontalShelfScroll";
import { MediaCard } from "@/components/MediaCard";
import { TvShelf } from "@/components/TvShelf";
import { useTvPresentation } from "@/lib/use-living-room-home-layout";
import { ChevronRight } from "lucide-react";
import Link from "next/link";

export type MediaShelfItem = {
  id: number;
  href: string;
  poster?: string;
  title: string;
  subtitle?: string;
  rating?: string;
  badge?: string;
  categoryId?: string;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  onRemove?: () => void;
  /** Primary action — play/resume. When set, card click plays; use `detailHref` for info. */
  onClick?: () => void;
  detailHref?: string;
};

type MediaShelfProps = {
  /** Section heading text */
  title: string;
  /** Optional eyebrow above the title */
  eyebrow?: string;
  items: MediaShelfItem[];
  /** Optional "See all" link */
  seeAllHref?: string;
  hoverPreview?: boolean;
};

function ShelfCards({
  items,
  tv = false,
  hoverPreview = false,
}: {
  items: MediaShelfItem[];
  tv?: boolean;
  hoverPreview?: boolean;
}) {
  return (
    <>
      {items.map((item) => {
        const card = (
          <MediaCard
            href={item.onClick ? undefined : item.href}
            onClick={item.onClick}
            detailHref={item.detailHref ?? (item.onClick ? item.href : undefined)}
            poster={item.poster}
            title={item.title}
            subtitle={item.subtitle}
            rating={item.rating}
            badge={item.badge}
            isFavorite={item.isFavorite}
            onToggleFavorite={item.onToggleFavorite}
            onRemove={item.onRemove}
          />
        );
        if (tv) {
          return (
            <div key={item.id} className="tv-home-shelf-card shrink-0">
              {card}
            </div>
          );
        }
        if (hoverPreview && (item.href || item.detailHref)) {
          return (
            <CatalogHoverShelfWrap key={item.id} item={item}>
              {card}
            </CatalogHoverShelfWrap>
          );
        }
        return (
          <div
            key={item.id}
            className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] max-sm:w-[30vw] max-sm:min-w-[6.5rem] max-sm:max-w-[7.25rem] snap-start snap-always"
          >
            {card}
          </div>
        );
      })}
    </>
  );
}

/**
 * A horizontally scrollable row of MediaCards — the Netflix-style shelf
 * used on Movies / Series pages for "Recently watched", "Top Rated", etc.
 */
export function MediaShelf({
  title,
  eyebrow,
  items,
  seeAllHref,
  hoverPreview = false,
}: MediaShelfProps) {
  const tvPresentation = useTvPresentation();

  if (items.length === 0) return null;

  const header = (
    <div className="flex items-end justify-between mb-3 px-0">
      <div>
        {eyebrow && (
          <p className="text-[11px] font-semibold uppercase tracking-widest text-(--brand-2) mb-0.5">
            {eyebrow}
          </p>
        )}
        <h2 className="text-base font-bold text-(--text) leading-tight">
          {title}
        </h2>
      </div>
      {seeAllHref && (
        <Link
          href={seeAllHref}
          className="flex items-center gap-0.5 text-xs text-(--text-dim) hover:text-(--text) transition-colors shrink-0"
        >
          See all
          <ChevronRight className="size-3.5" />
        </Link>
      )}
    </div>
  );

  if (tvPresentation) {
    return (
      <section>
        {eyebrow && !title ? null : eyebrow && title ? (
          <div className="mb-1 px-0">
            <p className="text-[11px] font-semibold uppercase tracking-widest text-(--brand-2) mb-0.5">
              {eyebrow}
            </p>
          </div>
        ) : null}
        <TvShelf title={title} seeAllHref={seeAllHref}>
          <ShelfCards items={items} tv />
        </TvShelf>
      </section>
    );
  }

  return (
    <section>
      {header}
      <HorizontalShelfScroll>
        <ShelfCards items={items} hoverPreview={hoverPreview} />
      </HorizontalShelfScroll>
    </section>
  );
}
