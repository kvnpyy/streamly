"use client";

import { catalogHeroImageProxy } from "@/lib/catalog-hero-image";
import { buildImageProxy } from "@/lib/xtream";
import { cn } from "@/lib/utils";
import { Star } from "lucide-react";
import type { ReactNode } from "react";

type CatalogDetailHeroProps = {
  title: string;
  logoUrl?: string | null;
  backdrop?: string | null;
  poster?: string | null;
  year?: string | null;
  rating?: string | null;
  runtime?: string | null;
  genres?: string[];
  synopsis?: string | null;
  backLink: ReactNode;
  actions: ReactNode;
  belowFold?: ReactNode;
  className?: string;
  /** Netflix-style full-bleed backdrop hero (catalog / Sources detail). */
  fullBleed?: boolean;
  /** Shorter hero on phone so season tabs stay in the first screen. */
  compactMobile?: boolean;
};

function resolveDetailBackdropSrc(
  backdrop?: string | null,
  poster?: string | null
): string | undefined {
  const width =
    typeof window !== "undefined" ? window.innerWidth : 1440;
  for (const raw of [backdrop, poster]) {
    const src = catalogHeroImageProxy(raw, width) ?? buildImageProxy(raw);
    if (src) return src;
  }
  return undefined;
}

export function CatalogDetailHero({
  title,
  logoUrl,
  backdrop,
  poster,
  year,
  rating,
  runtime,
  genres,
  synopsis,
  backLink,
  actions,
  belowFold,
  className,
  fullBleed = false,
  compactMobile = false,
}: CatalogDetailHeroProps) {
  const backdropSrc = resolveDetailBackdropSrc(backdrop, poster);
  const posterSrc = poster ? buildImageProxy(poster) : undefined;
  const logoSrc = logoUrl ? buildImageProxy(logoUrl) : undefined;
  const ratingNum = rating ? parseFloat(rating) : NaN;

  if (fullBleed) {
    return (
      <div className={cn("relative -mx-4 sm:-mx-6 lg:-mx-8", className)}>
        <section
          data-catalog-detail-hero
          data-catalog-detail-backdrop-src={backdropSrc ?? undefined}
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
            "relative min-h-[48vh] sm:min-h-[52vh] overflow-hidden",
            compactMobile && "max-md:min-h-[34vh]"
          )}
          aria-label={title}
        >
          {backdropSrc ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                data-catalog-detail-backdrop
                src={backdropSrc}
                alt=""
                className="absolute inset-0 size-full object-cover"
                fetchPriority="high"
              />
              <div className="absolute inset-0 bg-gradient-to-r from-(--bg-0) via-(--bg-0)/75 to-(--bg-0)/25" />
              <div className="absolute inset-0 bg-gradient-to-t from-(--bg-0) via-(--bg-0)/35 to-transparent" />
            </>
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-(--brand)/25 via-(--bg-2) to-(--bg-0)" />
          )}
          <div className="relative flex flex-col justify-end min-h-[inherit] p-5 sm:p-8 lg:p-10 pb-6 sm:pb-8">
            <div className="mb-4">{backLink}</div>
            <div className="flex flex-col sm:flex-row sm:items-end gap-6 max-w-5xl">
              {posterSrc ? (
                <div className="hidden sm:block shrink-0 w-[120px] lg:w-[140px]">
                  <div className="aspect-[2/3] rounded-lg overflow-hidden border border-white/10 shadow-xl">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={posterSrc}
                      alt=""
                      className="size-full object-cover"
                      loading="eager"
                    />
                  </div>
                </div>
              ) : null}
              <div className="min-w-0 space-y-3">
                {logoSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={logoSrc}
                    alt={title}
                    className="max-h-16 sm:max-h-20 lg:max-h-24 w-auto object-contain object-left drop-shadow-lg"
                  />
                ) : (
                  <h1
                    data-series-detail-title
                    className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-balance"
                  >
                    {title}
                  </h1>
                )}
                <p className="flex flex-wrap items-center gap-2 text-sm text-(--text-dim)">
                  {year ? <span>{year}</span> : null}
                  {runtime ? <span>{runtime}</span> : null}
                  {Number.isFinite(ratingNum) && ratingNum > 0 ? (
                    <span className="chip flex items-center gap-1.5 text-amber-300">
                      <Star className="size-3.5 fill-amber-300" />
                      {ratingNum.toFixed(1)}
                    </span>
                  ) : null}
                  {genres?.length ? (
                    <span className="text-xs text-(--text-muted)">
                      {genres.slice(0, 5).join(" · ")}
                    </span>
                  ) : null}
                </p>
                {synopsis ? (
                  <p
                    data-series-detail-description
                    className="text-sm sm:text-base text-(--text) leading-relaxed max-w-3xl line-clamp-4 sm:line-clamp-5"
                  >
                    {synopsis}
                  </p>
                ) : null}
                <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div>
              </div>
            </div>
          </div>
        </section>
        {belowFold ? (
          <div className="px-4 sm:px-6 lg:px-8 pt-6">{belowFold}</div>
        ) : null}
      </div>
    );
  }

  return (
    <div className={cn("relative", className)}>
      <div className="absolute inset-x-0 top-0 -z-10 h-[min(52vh,440px)] overflow-hidden pointer-events-none">
        {backdropSrc ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={backdropSrc}
              alt=""
              className="size-full object-cover opacity-40"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-(--bg-0)/30 via-(--bg-0)/80 to-(--bg-0)" />
          </>
        ) : (
          <div className="size-full bg-gradient-to-b from-(--brand)/15 to-(--bg-0)" />
        )}
      </div>

      <div className="space-y-6 pt-2">
        {backLink}
        <div className="grid grid-cols-12 gap-6 items-start">
          {posterSrc ? (
            <div className="col-span-12 md:col-span-4 lg:col-span-3">
              <div className="card overflow-hidden max-w-[240px] mx-auto md:mx-0">
                <div className="aspect-[2/3] bg-(--bg-3)">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={posterSrc}
                    alt=""
                    className="size-full object-cover"
                    loading="eager"
                  />
                </div>
              </div>
            </div>
          ) : null}
          <div
            className={cn(
              "min-w-0 space-y-4",
              posterSrc ? "col-span-12 md:col-span-8 lg:col-span-9" : "col-span-12"
            )}
          >
            <h1 className="text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight text-balance">
              {title}
            </h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-(--text-dim)">
              {year ? <span>{year}</span> : null}
              {Number.isFinite(ratingNum) && ratingNum > 0 ? (
                <span className="chip flex items-center gap-1.5 text-amber-300">
                  <Star className="size-3.5 fill-amber-300" />
                  {ratingNum.toFixed(1)}
                </span>
              ) : null}
            </p>
            {genres?.length ? (
              <p className="text-xs text-(--text-muted)">
                {genres.slice(0, 5).join(" · ")}
              </p>
            ) : null}
            {synopsis ? (
              <p className="text-(--text) leading-relaxed max-w-3xl line-clamp-6 sm:line-clamp-none">
                {synopsis}
              </p>
            ) : null}
            <div className="flex flex-wrap items-center gap-2 pt-1">{actions}</div>
          </div>
        </div>
        {belowFold}
      </div>
    </div>
  );
}