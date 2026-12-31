"use client";

import { buildImageProxy } from "@/lib/xtream";
import { cn } from "@/lib/utils";
import { Star } from "lucide-react";
import type { ReactNode } from "react";

type CatalogDetailHeroProps = {
  title: string;
  backdrop?: string | null;
  poster?: string | null;
  year?: string | null;
  rating?: string | null;
  genres?: string[];
  synopsis?: string | null;
  backLink: ReactNode;
  actions: ReactNode;
  belowFold?: ReactNode;
  className?: string;
};

export function CatalogDetailHero({
  title,
  backdrop,
  poster,
  year,
  rating,
  genres,
  synopsis,
  backLink,
  actions,
  belowFold,
  className,
}: CatalogDetailHeroProps) {
  const backdropSrc = buildImageProxy(backdrop || poster);
  const ratingNum = rating ? parseFloat(rating) : NaN;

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
          {poster ? (
            <div className="col-span-12 md:col-span-4 lg:col-span-3">
              <div className="card overflow-hidden max-w-[240px] mx-auto md:mx-0">
                <div className="aspect-[2/3] bg-(--bg-3)">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={buildImageProxy(poster)}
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
              poster ? "col-span-12 md:col-span-8 lg:col-span-9" : "col-span-12"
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