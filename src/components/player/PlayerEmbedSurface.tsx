"use client";

import { ArrowLeft, Maximize2 } from "lucide-react";
import { useRef, useState } from "react";
import {
  applyEmbedPreferencePlaceholders,
} from "@/lib/stream-sources/embed-template";
import {
  embedMessageKind,
  embedOriginFromUrl,
  embedPlaybackProgressSec,
  isTrustedEmbedMessage,
} from "@/lib/stream-sources/embed-events";

type PlayerEmbedSurfaceProps = {
  src: string;
  sourceName?: string | null;
  muted?: boolean;
  autoplay?: boolean;
  onBack: () => void;
  onFullscreen: () => void;
  onPlaybackFailed?: () => void;
  onEmbedProgress?: (seconds: number) => void;
  onEmbedStarted?: () => void;
};

export function embedMixedContentBlocked(
  src: string,
  pageProtocol: string
): boolean {
  return pageProtocol === "https:" && /^\s*http:\/\//i.test(src);
}

const LOAD_TIMEOUT_MS = 15_000;

export function PlayerEmbedSurface({
  src,
  sourceName,
  muted = false,
  autoplay = true,
  onBack,
  onFullscreen,
  onPlaybackFailed,
  onEmbedProgress,
  onEmbedStarted,
}: PlayerEmbedSurfaceProps) {
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [inView, setInView] = useState(false);
  const mixedBlocked =
    typeof window !== "undefined" &&
    embedMixedContentBlocked(src, window.location.protocol);
  const loaded = loadedSrc === src;
  const failed = failedSrc === src;
  const frameSrc = applyEmbedPreferencePlaceholders(src, { autoplay, muted });

  const observeStage = (node: HTMLDivElement | null) => {
    if (!node || typeof IntersectionObserver === "undefined") {
      if (node) setInView(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      setInView(entries.some((entry) => entry.isIntersecting));
    });
    observer.observe(node);
    return () => observer.disconnect();
  };

  const watchMessages = (node: HTMLIFrameElement | null) => {
    frameRef.current = node;
    if (!node) return;
    const origin = embedOriginFromUrl(src);
    let started = false;
    let lastProgressAt = 0;
    const onMessage = (event: MessageEvent) => {
      if (!isTrustedEmbedMessage(event, origin, node.contentWindow)) return;
      const kind = embedMessageKind(event.data);
      if (kind === "error") {
        setFailedSrc(src);
        onPlaybackFailed?.();
        return;
      }
      const sec = embedPlaybackProgressSec(event.data);
      if (sec != null && onEmbedProgress) {
        const now = Date.now();
        if (now - lastProgressAt >= 4000) {
          lastProgressAt = now;
          onEmbedProgress(sec);
        }
      }
      if (!started && (sec != null || kind === "ended")) {
        started = true;
        onEmbedStarted?.();
      }
    };
    window.addEventListener("message", onMessage);
    const timer = window.setTimeout(() => {
      setLoadedSrc((current) => {
        if (current !== src) {
          setFailedSrc(src);
          onPlaybackFailed?.();
        }
        return current;
      });
    }, LOAD_TIMEOUT_MS);
    return () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(timer);
    };
  };

  const showFrame = !mixedBlocked && inView;

  return (
    <div
      ref={observeStage}
      data-embed-stage=""
      className="absolute inset-0 z-[20] flex h-full w-full flex-col bg-black"
    >
      <div className="flex shrink-0 items-center gap-2 px-3 py-2 pointer-events-auto">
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
      <div className="relative min-h-0 w-full flex-1">
        {showFrame ? (
          <iframe
            ref={watchMessages}
            src={frameSrc}
            title="Embed playback"
            loading="lazy"
            className="absolute inset-0 z-[20] h-full w-full border-0 bg-black"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="no-referrer"
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            onLoad={() => {
              setLoadedSrc(src);
              onEmbedStarted?.();
            }}
          />
        ) : null}
        {mixedBlocked ? (
          <div
            role="alert"
            className="absolute inset-0 z-[21] grid place-items-center bg-black px-6 text-center text-white"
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
        {failed && !mixedBlocked ? (
          <div
            role="status"
            data-embed-failed=""
            className="absolute bottom-3 left-1/2 z-[22] flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/15 bg-black/80 px-3 py-2 text-sm text-white"
          >
            <span>The embed couldn&apos;t play this title</span>
            <button
              type="button"
              onClick={onBack}
              className="rounded-lg bg-white/10 px-2.5 py-1 text-xs font-medium hover:bg-white/15"
            >
              Back
            </button>
          </div>
        ) : null}
      </div>
      {!mixedBlocked && !loaded ? (
        <span className="sr-only" data-embed-loading="">
          Loading embed
        </span>
      ) : null}
    </div>
  );
}
