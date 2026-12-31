"use client";

import { ArrowLeft, Maximize2 } from "lucide-react";
import { useState } from "react";

type PlayerEmbedSurfaceProps = {
  src: string;
  sourceName?: string | null;
  onBack: () => void;
  onFullscreen: () => void;
};

export function embedMixedContentBlocked(
  src: string,
  pageProtocol: string
): boolean {
  return pageProtocol === "https:" && /^\s*http:\/\//i.test(src);
}

export function PlayerEmbedSurface({
  src,
  sourceName,
  onBack,
  onFullscreen,
}: PlayerEmbedSurfaceProps) {
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const mixedBlocked =
    typeof window !== "undefined" &&
    embedMixedContentBlocked(src, window.location.protocol);
  const loaded = loadedSrc === src;

  return (
    <>
      {mixedBlocked ? null : (
        <iframe
          key={src}
          src={src}
          title="Embed playback"
          className="absolute inset-0 z-[6] size-full border-0 bg-black"
          sandbox="allow-scripts allow-same-origin allow-presentation"
          referrerPolicy="no-referrer"
          allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
          allowFullScreen
          onLoad={() => setLoadedSrc(src)}
        />
      )}
      {mixedBlocked ? (
        <div
          role="alert"
          className="absolute inset-0 z-[7] grid place-items-center bg-black px-6 text-center text-white"
        >
          <div className="max-w-md space-y-2">
            <p className="text-lg font-semibold">This embed could not load</p>
            <p className="text-sm text-white/75">
              The embed page uses http:// while Streamly is served over HTTPS, so
              the browser blocks it as mixed content. The embed server needs an
              HTTPS address.
            </p>
          </div>
        </div>
      ) : null}
      <div className="absolute top-4 left-4 z-[25] flex items-center gap-2 pointer-events-auto">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 rounded-xl bg-black/65 border border-white/15 px-3 py-2 text-sm text-white hover:bg-black/80"
        >
          <ArrowLeft className="size-4" aria-hidden />
          Back
        </button>
        <button
          type="button"
          onClick={onFullscreen}
          className="inline-flex items-center gap-1.5 rounded-xl bg-black/65 border border-white/15 px-3 py-2 text-sm text-white hover:bg-black/80"
          aria-label="Fullscreen"
        >
          <Maximize2 className="size-4" aria-hidden />
          Fullscreen
        </button>
        {sourceName ? (
          <span
            data-playing-via=""
            className="rounded-xl bg-black/65 border border-white/15 px-3 py-2 text-xs text-white/85"
          >
            Playing via {sourceName}
          </span>
        ) : null}
      </div>
      {!mixedBlocked && !loaded ? (
        <span className="sr-only" data-embed-loading="">
          Loading embed
        </span>
      ) : null}
    </>
  );
}
