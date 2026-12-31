"use client";

import { ArrowLeft, Maximize2 } from "lucide-react";

type PlayerEmbedSurfaceProps = {
  src: string;
  onBack: () => void;
  onFullscreen: () => void;
};

export function PlayerEmbedSurface({
  src,
  onBack,
  onFullscreen,
}: PlayerEmbedSurfaceProps) {
  return (
    <>
      <iframe
        src={src}
        title="Embed playback"
        className="absolute inset-0 z-[6] size-full border-0 bg-black"
        sandbox="allow-scripts allow-same-origin allow-presentation"
        referrerPolicy="no-referrer"
        allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
        allowFullScreen
      />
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
      </div>
    </>
  );
}