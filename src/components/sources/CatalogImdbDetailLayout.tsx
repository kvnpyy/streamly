"use client";

import { CatalogDetailHero } from "@/components/catalog/CatalogDetailHero";
import { CastGallery } from "@/components/CastGallery";
import { CatalogSimilarImdbShelf } from "@/components/sources/CatalogSimilarImdbShelf";
import type { VodCatalogMetadata } from "@/lib/vod-metadata/types";
import { MY_LIST_LABEL } from "@/lib/my-list";
import { cn } from "@/lib/utils";
import { Clapperboard, Heart, Play } from "lucide-react";
import { TvFocusRoot } from "@/components/tv/TvFocusRoot";
import { handleTvCatalogSpatialKeyDown } from "@/lib/tv-catalog-spatial-keydown";
import type { ReactNode } from "react";
import { useRef } from "react";

type CatalogImdbDetailLayoutProps = {
  meta: VodCatalogMetadata;
  backLink: ReactNode;
  mediaType: "movie" | "tv";
  listBackHref: "/app/movies" | "/app/series";
  playAction: ReactNode;
  myList: {
    active: boolean;
  };
  onToggleMyList: () => void;
  episodes?: ReactNode;
  playError?: string | null;
  playingLabel?: string | null;
};

export function CatalogImdbDetailLayout({
  meta,
  backLink,
  mediaType,
  playAction,
  myList,
  onToggleMyList,
  episodes,
  playError,
  playingLabel,
}: CatalogImdbDetailLayoutProps) {
  const trailerKey = meta.trailerYoutubeKey?.trim();
  const focusRootRef = useRef<HTMLDivElement>(null);

  return (
    <TvFocusRoot>
    <div
      ref={focusRootRef}
      className="pb-10"
      onKeyDown={(e) => {
        const root = focusRootRef.current;
        if (root) handleTvCatalogSpatialKeyDown(root, e.nativeEvent);
      }}
    >
      <CatalogDetailHero
        fullBleed
        compactMobile={mediaType === "tv"}
        title={meta.name ?? "Title"}
        logoUrl={meta.logo}
        backdrop={meta.background}
        poster={meta.poster}
        year={meta.year}
        rating={meta.rating}
        runtime={meta.runtime ?? undefined}
        genres={meta.genres}
        synopsis={meta.synopsis}
        backLink={backLink}
        actions={
          <div
            className="flex flex-wrap items-center gap-2 w-full"
            data-tv-shelf-row
            data-catalog-detail-actions
          >
            {playAction}
            <button
              type="button"
              data-tv-card-root
              onClick={onToggleMyList}
              className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium transition-colors focus-ring"
            >
              <Heart
                className={cn("size-4", myList.active && "fill-rose-400 text-rose-400")}
                aria-hidden
              />
              {myList.active ? `In ${MY_LIST_LABEL}` : MY_LIST_LABEL}
            </button>
            {trailerKey ? (
              <a
                href={`https://www.youtube.com/watch?v=${encodeURIComponent(trailerKey)}`}
                target="_blank"
                rel="noopener noreferrer"
                data-tv-card-root
                className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-4 rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-sm font-medium transition-colors focus-ring"
              >
                <Clapperboard className="size-4" aria-hidden />
                Trailer
              </a>
            ) : null}
            {playingLabel ? (
              <p className="basis-full text-xs text-(--text-muted)">
                Now playing: {playingLabel}
              </p>
            ) : null}
            {playError ? (
              <p className="basis-full text-sm text-(--danger)" role="alert">
                {playError}
              </p>
            ) : null}
          </div>
        }
        belowFold={
          <div className="space-y-2">
            {(meta.director || (meta.creators?.length ?? 0) > 0) && (
              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2 text-sm max-w-3xl mb-6">
                {meta.director ? (
                  <div>
                    <dt className="text-(--text-muted) text-xs uppercase tracking-wide">
                      Director
                    </dt>
                    <dd className="text-(--text) mt-0.5">{meta.director}</dd>
                  </div>
                ) : null}
                {meta.creators?.length ? (
                  <div>
                    <dt className="text-(--text-muted) text-xs uppercase tracking-wide">
                      {meta.creators.length > 1 ? "Creators" : "Creator"}
                    </dt>
                    <dd className="text-(--text) mt-0.5">{meta.creators.join(", ")}</dd>
                  </div>
                ) : null}
              </dl>
            )}
            {episodes}
            <div data-catalog-cast-row data-tv-shelf-row>
              <CastGallery
                tmdbId={meta.tmdbId}
                title={meta.name ?? ""}
                year={meta.year}
                mediaType={mediaType}
              />
            </div>
            <CatalogSimilarImdbShelf items={meta.similar ?? []} kind={meta.kind} />
          </div>
        }
      />
    </div>
    </TvFocusRoot>
  );
}