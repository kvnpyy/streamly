"use client";

import { useTmdbArtwork } from "@/hooks/use-tmdb-artwork";
import { buildImageProxy } from "@/lib/xtream";
import { cn } from "@/lib/utils";
import type { LiveStream } from "@/lib/xtream-types";
import { Heart, Play, Radio } from "lucide-react";

type LiveSpotlightHeroProps = {
  stream: LiveStream;
  nowPlaying?: string;
  categoryLine?: string;
  isFavorite: boolean;
  onToggleFavorite: () => void;
  onPlay: () => void;
  compact?: boolean;
  className?: string;
};

export function LiveSpotlightHero({
  stream,
  nowPlaying,
  categoryLine,
  isFavorite,
  onToggleFavorite,
  onPlay,
  compact = false,
  className,
}: LiveSpotlightHeroProps) {
  const programmeArt = useTmdbArtwork(nowPlaying?.trim() || undefined);
  const logo = buildImageProxy(stream.stream_icon);
  const backdrop = programmeArt || logo;

  return (
    <section
      className={cn(
        "relative overflow-hidden rounded-none sm:rounded-2xl border-0 sm:border border-(--line)",
        compact ? "min-h-[180px]" : "min-h-[240px] sm:min-h-[300px]",
        className
      )}
      aria-label={`Featured channel ${stream.name}`}
    >
      {backdrop ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={backdrop} alt="" className="absolute inset-0 size-full object-cover" />
          <div className="absolute inset-0 bg-gradient-to-r from-(--bg-0) via-(--bg-0)/90 to-(--bg-0)/40" />
          <div className="absolute inset-0 bg-gradient-to-t from-(--bg-0) to-transparent" />
        </>
      ) : (
        <div className="absolute inset-0 bg-gradient-to-br from-(--brand)/25 to-(--bg-0)" />
      )}

      <div
        className={cn(
          "relative flex flex-col sm:flex-row sm:items-end gap-4 justify-end min-h-[inherit]",
          compact ? "p-4" : "p-5 sm:p-8"
        )}
      >
        {logo ? (
          <div className="hidden sm:flex shrink-0 size-20 rounded-xl border border-white/15 bg-black/40 p-2 items-center justify-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={logo} alt="" className="max-h-full max-w-full object-contain" />
          </div>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-(--brand-2) mb-1 flex items-center gap-1.5">
            <Radio className="size-3.5" aria-hidden />
            Live now
          </p>
          <h2 className={cn("font-semibold tracking-tight text-(--text)", compact ? "text-xl" : "text-2xl sm:text-3xl")}>
            {stream.name}
          </h2>
          {nowPlaying ? (
            <p className="mt-1 text-sm text-(--text-dim) line-clamp-2">{nowPlaying}</p>
          ) : categoryLine ? (
            <p className="mt-1 text-sm text-(--text-dim)">{categoryLine}</p>
          ) : null}
          <div className="flex flex-wrap items-center gap-2 mt-4">
            <button
              type="button"
              data-tv-card-root
              onClick={onPlay}
              className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-5 rounded-xl btn-brand text-sm font-medium"
            >
              <Play className="size-4 fill-white" aria-hidden />
              Watch live
            </button>
            <button
              type="button"
              data-tv-card-root
              onClick={onToggleFavorite}
              aria-label={isFavorite ? "Remove from favourites" : "Add to favourites"}
              className={cn(
                "inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-4 rounded-xl border text-sm font-medium transition-colors",
                isFavorite
                  ? "bg-(--danger)/15 border-(--danger)/30 text-(--danger)"
                  : "bg-white/10 border-white/15 hover:bg-white/15"
              )}
            >
              <Heart className={cn("size-4", isFavorite && "fill-current")} />
              {isFavorite ? "Favourited" : "Favourite"}
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}