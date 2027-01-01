"use client";

import { Heart, Info, Play } from "lucide-react";
import Link from "next/link";
import { useState, type ReactNode } from "react";
import { isAppPublicMediaPath, proxiedCssBackground } from "@/lib/image-proxy";
import { MY_LIST_LABEL } from "@/lib/my-list";
import { cn } from "@/lib/utils";
import type { MediaShelfItem } from "@/components/MediaShelf";

type CatalogHoverShelfWrapProps = {
  item: MediaShelfItem;
  children: ReactNode;
};

export function CatalogHoverShelfWrap({ item, children }: CatalogHoverShelfWrapProps) {
  const [open, setOpen] = useState(false);
  const href = item.detailHref ?? item.href;
  const posterBg = proxiedCssBackground(item.poster);
  const directPoster =
    item.poster && isAppPublicMediaPath(item.poster) ? item.poster : undefined;

  return (
    <div
      className="relative shrink-0 w-[clamp(6.75rem,30vw,10rem)] max-sm:w-[30vw] max-sm:min-w-[6.5rem] max-sm:max-w-[7.25rem] snap-start snap-always"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onFocusCapture={() => setOpen(true)}
      onBlurCapture={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setOpen(false);
      }}
    >
      {children}
      {open && href ? (
        <div
          className={cn(
            "pointer-events-none absolute left-1/2 bottom-0 z-50 hidden md:block w-[18rem]",
            "-translate-x-1/2 translate-y-2"
          )}
          aria-hidden
        >
          <div className="pointer-events-auto overflow-hidden rounded-xl border border-white/15 bg-(--bg-1) shadow-[0_24px_60px_-12px_rgba(0,0,0,0.85)] origin-bottom scale-[1.12] transition-transform">
            <div className="relative aspect-video w-full overflow-hidden">
              {directPoster ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={directPoster}
                  alt=""
                  className="absolute inset-0 size-full object-cover"
                />
              ) : (
                <div
                  className="absolute inset-0 bg-cover bg-center"
                  style={{ backgroundImage: posterBg }}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-(--bg-0) via-(--bg-0)/40 to-transparent" />
            </div>
            <div className="p-3 space-y-2">
              <p className="text-sm font-semibold text-(--text) line-clamp-1">{item.title}</p>
              {item.subtitle ? (
                <p className="text-xs text-(--text-muted) line-clamp-1">{item.subtitle}</p>
              ) : null}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Link
                  href={href}
                  className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg btn-brand text-xs font-medium"
                >
                  <Play className="size-3.5 fill-white" aria-hidden />
                  Play
                </Link>
                {item.onToggleFavorite ? (
                  <button
                    type="button"
                    onClick={(e) => {
                      e.preventDefault();
                      item.onToggleFavorite?.();
                    }}
                    className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg bg-white/10 border border-white/15 text-xs font-medium hover:bg-white/15"
                  >
                    <Heart
                      className={cn("size-3.5", item.isFavorite && "fill-current")}
                      aria-hidden
                    />
                    {MY_LIST_LABEL}
                  </button>
                ) : null}
                <Link
                  href={href}
                  className="inline-flex items-center gap-1.5 min-h-9 px-3 rounded-lg bg-white/10 border border-white/15 text-xs font-medium hover:bg-white/15"
                >
                  <Info className="size-3.5" aria-hidden />
                  More info
                </Link>
              </div>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}