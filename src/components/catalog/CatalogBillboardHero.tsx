"use client";

import type { CatalogBillboardSlide } from "@/lib/catalog-billboard";
import { useRotatingIndex } from "@/lib/use-rotating-index";
import {
  catalogHeroBillboardImgSizes,
  catalogHeroImageProxy,
  catalogHeroImageSrcSet,
} from "@/lib/catalog-hero-image";
import { buildImageProxy } from "@/lib/xtream";
import { cn } from "@/lib/utils";
import { MY_LIST_LABEL } from "@/lib/my-list";
import { Heart, Info, Play, Star } from "lucide-react";
import Link from "next/link";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import { useVodCatalogMetadata } from "@/hooks/use-vod-catalog-metadata";

type CatalogBillboardHeroProps = {
  slides: CatalogBillboardSlide[];
  kind: VodCatalogKind;
  compact?: boolean;
  feature?: boolean;
  featuredIndex?: number;
  className?: string;
};

function slideRating(rating?: string | number): string | null {
  if (rating == null || rating === "") return null;
  const n = typeof rating === "number" ? rating : parseFloat(rating);
  if (!Number.isFinite(n) || n <= 0) return null;
  return n.toFixed(1);
}

/** Prefer slide billboard art; metadata background must not block a valid slide backdrop. */
function resolveBillboardBackdropSrc(
  slide: CatalogBillboardSlide,
  enrichedBackdrop?: string | null
): string | undefined {
  const candidates = [slide.backdrop, enrichedBackdrop, slide.poster];
  const width =
    typeof window !== "undefined" ? window.innerWidth : 1440;
  for (const raw of candidates) {
    const src = catalogHeroImageProxy(raw, width) ?? buildImageProxy(raw);
    if (src) return src;
  }
  return undefined;
}

function CatalogBillboardSlideView({
  slide,
  compact,
  feature,
  enrichedBackdrop,
  enrichedSynopsis,
  enrichedGenres,
}: {
  slide: CatalogBillboardSlide;
  compact: boolean;
  feature?: boolean;
  enrichedBackdrop?: string | null;
  enrichedSynopsis?: string | null;
  enrichedGenres?: string[];
}) {
  const backdropSrc = resolveBillboardBackdropSrc(slide, enrichedBackdrop);
  const backdropSrcSet =
    catalogHeroImageSrcSet(slide.backdrop ?? enrichedBackdrop ?? slide.poster) ??
    undefined;
  const synopsis = enrichedSynopsis || slide.synopsis;
  const genres = enrichedGenres?.length ? enrichedGenres : slide.genres;
  const rating = slideRating(slide.rating);

  return (
    <section
      data-catalog-billboard-hero
      {...(feature ? { "data-tv-shelf-row": "" } : {})}
      data-catalog-billboard-backdrop-src={backdropSrc ?? undefined}
      style={
        backdropSrc
          ? {
              backgroundImage: `url("${backdropSrc.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}")`,
              backgroundSize: "cover",
              backgroundPosition: "center",
            }
          : undefined
      }
      className={cn(
        "relative overflow-hidden",
        feature
          ? "rounded-none border-0 min-h-[56vh] sm:min-h-[70vh]"
          : cn(
              "rounded-none sm:rounded-2xl border-0 sm:border border-(--line)",
              compact
                ? "min-h-[200px] sm:min-h-[240px]"
                : "min-h-[280px] sm:min-h-[380px] lg:min-h-[440px]"
            )
      )}
      aria-label={`Featured ${slide.title}`}
    >
      {backdropSrc ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            data-catalog-billboard-backdrop
            src={backdropSrc}
            srcSet={backdropSrcSet}
            alt=""
            sizes={catalogHeroBillboardImgSizes()}
            loading="eager"
            decoding="async"
            className="absolute inset-0 size-full object-cover"
            fetchPriority="high"
          />
          <div
            className={cn(
              "absolute inset-0 bg-gradient-to-r from-(--bg-0)/92 via-(--bg-0)/55 to-transparent",
              feature && "max-sm:from-(--bg-0)/90 max-sm:via-(--bg-0)/35 max-sm:to-transparent"
            )}
          />
          <div
            className={cn(
              "absolute inset-0 bg-gradient-to-t from-(--bg-0)/85 via-(--bg-0)/25 to-transparent",
              feature && "max-sm:from-(--bg-0)/95 max-sm:via-(--bg-0)/45 max-sm:to-transparent/10"
            )}
          />
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-(--brand)/30 via-(--bg-2) to-(--bg-0)" />
      )}

      <div
        className={cn(
          "relative flex flex-col justify-end min-h-[inherit]",
          feature &&
            "max-sm:justify-end max-sm:items-center max-sm:text-center max-sm:px-4 max-sm:pb-[max(1.5rem,env(safe-area-inset-bottom))]",
          compact ? "p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))]" : "p-5 sm:p-8 lg:p-10 pb-[max(1.25rem,env(safe-area-inset-bottom))]"
        )}
      >
        {slide.eyebrow ? (
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-(--brand-2) mb-2">
            {slide.eyebrow}
          </p>
        ) : null}
        <h2
          className={cn(
            "font-semibold tracking-tight text-(--text) max-w-3xl text-balance",
            compact
              ? "text-xl sm:text-2xl"
              : "text-2xl sm:text-4xl lg:text-5xl max-sm:min-h-[4rem] max-sm:line-clamp-2 leading-tight"
          )}
        >
          {slide.title}
        </h2>
        <p className="flex flex-wrap items-center justify-start gap-2 mt-2 text-sm text-(--text-dim) min-h-[2.75rem] max-sm:min-h-[3.25rem] max-sm:justify-center">
          {slide.year ? <span>{slide.year}</span> : null}
          {rating ? (
            <span className="inline-flex items-center gap-1 text-amber-300">
              <Star className="size-3.5 fill-amber-300" aria-hidden />
              {rating}
            </span>
          ) : null}
          {genres?.slice(0, 3).map((g) => (
            <span key={g} className="chip text-xs">
              {g}
            </span>
          ))}
        </p>
        {!compact ? (
          <p
            className={cn(
              "mt-3 text-sm sm:text-base text-(--text) max-w-2xl line-clamp-3 leading-relaxed min-h-[4.5rem]",
              feature && "max-sm:line-clamp-2 max-sm:max-w-md max-sm:mx-auto max-sm:text-(--text-dim)",
              !synopsis && "opacity-0 pointer-events-none select-none"
            )}
            aria-hidden={!synopsis}
          >
            {synopsis || "\u00a0"}
          </p>
        ) : null}
        <div
          className={cn(
            "flex flex-wrap items-center gap-2 mt-5",
            feature && "max-sm:justify-center"
          )}
        >
          {slide.onPlay ? (
            <button
              type="button"
              data-tv-card-root
              onClick={slide.onPlay}
              className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-5 rounded-xl btn-brand font-medium text-sm"
            >
              <Play className="size-4 fill-white" aria-hidden />
              {slide.playLabel ?? "Play"}
            </button>
          ) : (
            <Link
              href={slide.detailHref}
              data-tv-card-root
              className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-5 rounded-xl btn-brand font-medium text-sm"
            >
              <Play className="size-4 fill-white" aria-hidden />
              Play
            </Link>
          )}
          <Link
            href={slide.detailHref}
            data-tv-card-root
            className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium transition-colors focus-ring"
          >
            {feature ? (
              <>
                <Heart className="size-4 sm:hidden" aria-hidden />
                <Info className="size-4 hidden sm:block" aria-hidden />
                <span className="sm:hidden">{MY_LIST_LABEL}</span>
                <span className="hidden sm:inline">More info</span>
              </>
            ) : (
              <>
                <Info className="size-4" aria-hidden />
                More info
              </>
            )}
          </Link>
        </div>
      </div>
    </section>
  );
}

function CatalogBillboardSlideWithMeta({
  slide,
  kind,
  compact,
  feature,
  className,
}: {
  slide: CatalogBillboardSlide;
  kind: VodCatalogKind;
  compact: boolean;
  feature?: boolean;
  className?: string;
}) {
  const slideComplete =
    Boolean(slide.backdrop?.trim()) && Boolean(slide.synopsis?.trim());
  const enriched = useVodCatalogMetadata({
    kind,
    title: slide.title,
    year: slide.year ?? null,
    imdbId: slide.imdbId,
    enabled: !slideComplete && Boolean(slide.title || slide.imdbId),
  });
  const meta = enriched.data;

  return (
    <div
      className={cn(
        feature ? "-mx-4 sm:-mx-6 lg:-mx-8 mb-2" : "-mx-4 sm:mx-0 mb-2",
        className
      )}
    >
      <CatalogBillboardSlideView
        slide={slide}
        compact={compact}
        feature={feature}
        enrichedBackdrop={slide.backdrop ? undefined : meta?.background}
        enrichedSynopsis={slide.synopsis ? undefined : meta?.synopsis ?? undefined}
        enrichedGenres={slide.genres?.length ? undefined : meta?.genres}
      />
    </div>
  );
}

export function CatalogBillboardHero({
  slides,
  kind,
  compact = false,
  feature = false,
  featuredIndex,
  className,
}: CatalogBillboardHeroProps) {
  const rotate = useRotatingIndex(
    Math.max(slides.length, 1),
    10_000,
    feature || featuredIndex != null
  );
  if (slides.length === 0) return null;
  const index =
    featuredIndex != null
      ? ((featuredIndex % slides.length) + slides.length) % slides.length
      : rotate % slides.length;
  const slide = slides[index]!;

  return (
    <CatalogBillboardSlideWithMeta
      slide={slide}
      kind={kind}
      compact={compact}
      feature={feature}
      className={className}
    />
  );
}