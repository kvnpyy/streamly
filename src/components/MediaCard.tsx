"use client";

import { cn, safeStr } from "@/lib/utils";
import { isAppPublicMediaPath, proxiedCssBackground } from "@/lib/image-proxy";
import { Heart, Info, Play, Star, Trash2 } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";

/** Deterministic 0–359 hue from a string. */
function titleHue(title: unknown): number {
  const t = safeStr(title);
  let h = 0;
  for (let i = 0; i < t.length; i++) {
    h = (h * 31 + t.charCodeAt(i)) & 0xffff;
  }
  return h % 360;
}

/** Up to 2 initials from the first two words. */
function titleInitials(title: unknown): string {
  const words = safeStr(title)
    .replace(/[^a-zA-Z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "?";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return (words[0][0] + words[1][0]).toUpperCase();
}

export type MediaCardProps = {
  href?: string;
  onClick?: () => void;
  /** Detail page when primary action is play (`onClick`). */
  detailHref?: string;
  poster?: string;
  title: string;
  subtitle?: string;
  rating?: string | number;
  isFavorite?: boolean;
  onToggleFavorite?: () => void;
  /** Remove this title from Continue Watching. */
  onRemove?: () => void;
  badge?: string;
  className?: string;
  /**
   * How to fit the poster image.
   * "cover" (default) fills the card — good for movie posters.
   * "contain" keeps aspect ratio with padding — good for channel logos.
   */
  posterFit?: "cover" | "contain";
  /** Xtream panel base URL — required for relative provider logos. */
  panelServer?: string;
  /** LCP hero / first row — eager load and high priority. */
  priority?: boolean;
};

export function MediaCard({
  href,
  onClick,
  detailHref,
  poster,
  title,
  subtitle,
  rating,
  isFavorite,
  onToggleFavorite,
  onRemove,
  badge,
  className,
  posterFit = "cover",
  panelServer,
  priority = false,
}: MediaCardProps) {
  const ratingNum =
    typeof rating === "number"
      ? rating
      : rating
        ? parseFloat(rating)
        : undefined;

  const posterBg = proxiedCssBackground(poster, panelServer);
  const directPoster =
    poster && isAppPublicMediaPath(poster) ? poster : undefined;
  const hue = titleHue(title);
  const initials = titleInitials(title);
  const infoHref = detailHref ?? (onClick ? href : undefined);

  const withRemove = (node: ReactNode) => {
    if (!onRemove) return node;
    return (
      <div className="relative min-w-0">
        {node}
        <button
          type="button"
          data-tv-card-root
          aria-label={`Remove ${title} from continue watching`}
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onRemove();
          }}
          className="absolute top-12 right-2 z-20 size-8 rounded-lg bg-black/70 text-white grid place-items-center hover:bg-black/85 focus-ring"
        >
          <Trash2 className="size-3.5" aria-hidden />
        </button>
      </div>
    );
  };

  const inner = (
    <div
      className={cn(
        "group relative card overflow-hidden transition-all hover:border-(--line-2) hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-20px_rgba(124,92,255,0.6)] focus-within:border-(--line-2) focus-within:-translate-y-0.5 focus-within:shadow-[0_18px_40px_-20px_rgba(124,92,255,0.45)] [@media(hover:hover)]:hover:scale-[1.02] focus-within:scale-[1.02]",
        className
      )}
    >
      <div className="relative aspect-[2/3] overflow-hidden">
        <div
          className="absolute inset-0"
          style={{
            background: `linear-gradient(145deg, hsl(${hue},35%,18%) 0%, hsl(${(hue + 60) % 360},25%,12%) 100%)`,
          }}
        />

        <div className="absolute inset-0 grid place-items-center pointer-events-none">
          <span
            className="text-3xl font-bold select-none"
            style={{ color: `hsl(${hue},50%,65%)` }}
          >
            {initials}
          </span>
        </div>

        {directPoster ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={directPoster}
            alt=""
            width={320}
            height={480}
            sizes="(max-width: 640px) 30vw, 160px"
            loading={priority ? "eager" : "lazy"}
            decoding="async"
            fetchPriority={priority ? "high" : "auto"}
            className="absolute inset-0 size-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
          />
        ) : posterBg ? (
          <div
            className="absolute inset-0 transition-transform duration-500 group-hover:scale-[1.04]"
            style={{
              backgroundImage: posterBg,
              backgroundSize: posterFit === "contain" ? "contain" : "cover",
              backgroundPosition: "center",
              backgroundRepeat: "no-repeat",
            }}
          />
        ) : null}

        <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/0 to-black/0 opacity-90" />

        <div className="absolute top-2 left-2 flex gap-1.5">
          {badge && (
            <span className="text-[10px] uppercase tracking-wider px-2 py-1 rounded-md bg-black/55 backdrop-blur border border-white/10 text-white">
              {badge}
            </span>
          )}
          {ratingNum !== undefined && ratingNum > 0 && (
            <span className="flex items-center gap-1 text-[10px] px-2 py-1 rounded-md bg-black/55 backdrop-blur border border-white/10 text-amber-300">
              <Star className="size-3 fill-amber-300" />
              {ratingNum.toFixed(1)}
            </span>
          )}
        </div>

        {onToggleFavorite && (
          <button
            aria-label={isFavorite ? "Remove from My List" : "Add to My List"}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              onToggleFavorite();
            }}
            className={cn(
              "absolute top-2 right-2 min-h-11 min-w-11 grid place-items-center rounded-lg backdrop-blur transition-colors z-10",
              isFavorite
                ? "bg-(--danger)/90 text-white"
                : "bg-black/45 text-white/80 hover:bg-black/70"
            )}
          >
            <Heart
              className={cn("size-4", isFavorite && "fill-white")}
            />
          </button>
        )}

        {infoHref && onClick && (
          <Link
            href={infoHref}
            aria-label={`More info about ${title}`}
            onClick={(e) => e.stopPropagation()}
            className="absolute top-2 right-12 min-h-11 min-w-11 grid place-items-center rounded-lg bg-black/45 text-white/90 hover:bg-black/60 z-10 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100 transition-opacity"
          >
            <Info className="size-4" />
          </Link>
        )}

        <div
          className={cn(
            "absolute inset-x-0 bottom-0 p-3 transition-all",
            onClick
              ? "translate-y-0 opacity-100 [@media(hover:hover)]:translate-y-2 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:translate-y-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:group-focus-within:translate-y-0 [@media(hover:hover)]:group-focus-within:opacity-100"
              : "translate-y-2 opacity-0 group-hover:translate-y-0 group-hover:opacity-100"
          )}
        >
          <span className="inline-flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-lg btn-brand">
            <Play className="size-3.5 fill-white" /> Watch
          </span>
        </div>
      </div>
      <div className="p-3">
        <div className="text-sm font-medium text-(--text) line-clamp-1">
          {title}
        </div>
        {subtitle && (
          <div className="text-xs text-(--text-muted) line-clamp-1 mt-0.5">
            {subtitle}
          </div>
        )}
      </div>
    </div>
  );

  if (onClick) {
    return withRemove(
      <button
        type="button"
        data-tv-card-root
        tabIndex={0}
        onClick={onClick}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onClick();
          }
        }}
        className="block w-full text-left focus-ring rounded-2xl [&:focus-visible]:relative [&:focus-visible]:z-[1]"
      >
        {inner}
      </button>
    );
  }

  if (href) {
    return withRemove(
      <Link
        href={href}
        prefetch={false}
        data-tv-card-root
        tabIndex={0}
        className="block focus-ring rounded-2xl [&:focus-visible]:relative [&:focus-visible]:z-[1]"
      >
        {inner}
      </Link>
    );
  }

  return withRemove(<div className="block w-full">{inner}</div>);
}
