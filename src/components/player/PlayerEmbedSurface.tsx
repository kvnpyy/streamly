"use client";

import { ArrowLeft, ExternalLink, Maximize2 } from "lucide-react";
import { useRef, useState } from "react";
import { useNativeTvUa } from "@/components/TvBrowserProvider";
import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import { EMBED_STAGE_DATA_ATTR } from "@/lib/player-embed-compositing";
import {
  applyEmbedPreferencePlaceholders,
} from "@/lib/stream-sources/embed-template";
import {
  embedMessageKind,
  embedOriginFromUrl,
  embedPlaybackProgressSec,
  isTrustedEmbedMessage,
} from "@/lib/stream-sources/embed-events";
import {
  BRAVE_SETUP_BODY,
  BRAVE_SETUP_TITLE,
  EMBED_STALL_TIMEOUT_MS,
  detectBraveMobile,
  embedFrameAttrs,
  embedStallOverlayVisible,
  embedTestPanelVisible,
  markBraveMobileProxyCookie,
  openEmbedSameTab,
  openEmbedTopLevel,
  selectEmbedFrameSrc,
  syncEmbedTestSessionFlag,
  type EmbedFrameVariant,
} from "@/lib/stream-sources/embed-fallback";

type PlayerEmbedSurfaceProps = {
  src: string;
  proxySrc?: string | null;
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

const VARIANT_LABELS: Record<EmbedFrameVariant | "top-level", string> = {
  default: "Default embed",
  "no-sandbox": "Variant A: sandbox removed",
  "relaxed-sandbox": "Variant B: relaxed sandbox, referrer sent",
  "top-level": "Variant C: top-level open",
};

export function PlayerEmbedSurface({
  src,
  proxySrc,
  sourceName,
  muted = false,
  autoplay = true,
  onBack,
  onFullscreen,
  onPlaybackFailed,
  onEmbedProgress,
  onEmbedStarted,
}: PlayerEmbedSurfaceProps) {
  const nativeTv = useNativeTvUa();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [progressedSrc, setProgressedSrc] = useState<string | null>(null);
  const [stallSrc, setStallSrc] = useState<string | null>(null);
  const [inView, setInView] = useState(false);
  const [braveMobile, setBraveMobile] = useState(false);
  const [testRequested, setTestRequested] = useState(false);
  const [variant, setVariant] = useState<EmbedFrameVariant>("default");
  const [variantNote, setVariantNote] = useState<string | null>(null);
  const isAdmin = useStreamlyAdmin().data === true;
  const directFrameSrc = applyEmbedPreferencePlaceholders(src, { autoplay, muted });
  const filledProxySrc = proxySrc
    ? applyEmbedPreferencePlaceholders(proxySrc, { autoplay, muted })
    : null;
  const testPanel = embedTestPanelVisible({ requested: testRequested, isAdmin });
  const activeVariant: EmbedFrameVariant = testPanel ? variant : "default";
  const selected = selectEmbedFrameSrc({
    directSrc: directFrameSrc,
    proxySrc: filledProxySrc,
    braveMobile,
    activeVariant,
  });
  const frameSrc = selected.src;
  const mixedBlocked =
    !selected.usingProxy &&
    typeof window !== "undefined" &&
    embedMixedContentBlocked(src, window.location.protocol);
  const loaded = loadedSrc === src;
  const failed = failedSrc === src;
  const frameAttrs = embedFrameAttrs(activeVariant);
  const stallVisible = embedStallOverlayVisible({
    loaded,
    progressed: progressedSrc === src,
    stallElapsed: stallSrc === src,
    mixedBlocked,
  });

  const observeStage = (node: HTMLDivElement | null) => {
    if (!node) return;
    setTestRequested(syncEmbedTestSessionFlag(window.location.search));
    let cancelled = false;
    void detectBraveMobile().then((yes) => {
      if (!cancelled && yes) {
        markBraveMobileProxyCookie();
        setBraveMobile(true);
      }
    });
    if (nativeTv || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return () => {
        cancelled = true;
      };
    }
    const observer = new IntersectionObserver((entries) => {
      setInView(entries.some((entry) => entry.isIntersecting));
    });
    observer.observe(node);
    return () => {
      cancelled = true;
      observer.disconnect();
    };
  };

  const stallTimerRef = useRef<number | null>(null);

  const armStallTimer = () => {
    if (stallTimerRef.current != null) window.clearTimeout(stallTimerRef.current);
    stallTimerRef.current = window.setTimeout(() => {
      setStallSrc(src);
    }, EMBED_STALL_TIMEOUT_MS);
  };

  const watchMessages = (node: HTMLIFrameElement | null) => {
    frameRef.current = node;
    if (!node) return;
    const baseOrigin =
      typeof window !== "undefined" ? window.location.origin : undefined;
    const origin = embedOriginFromUrl(frameSrc, baseOrigin);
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
      if (sec != null || kind === "ended") {
        setProgressedSrc(src);
        if (!started) {
          started = true;
          onEmbedStarted?.();
        }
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

  const openTopLevel = () => openEmbedTopLevel(directFrameSrc);
  const openSameTab = () => openEmbedSameTab(directFrameSrc);

  const showFrame = !mixedBlocked && inView;

  return (
    <div
      ref={observeStage}
      {...{ [EMBED_STAGE_DATA_ATTR]: "" }}
      className="absolute inset-0 z-[20] flex h-full w-full flex-col bg-black"
    >
      <div className="flex shrink-0 flex-wrap items-center gap-2 px-3 py-2 pointer-events-auto">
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
      {testPanel ? (
        <div
          data-embed-test-panel=""
          className="flex shrink-0 flex-wrap items-center gap-2 px-3 pb-2 pointer-events-auto"
        >
          <button
            type="button"
            onClick={() => {
              setVariant("no-sandbox");
              setVariantNote(VARIANT_LABELS["no-sandbox"]);
            }}
            className="rounded-lg border border-amber-300/40 bg-amber-950/70 px-2.5 py-1.5 text-xs text-amber-50"
          >
            A: No sandbox
          </button>
          <button
            type="button"
            onClick={() => {
              setVariant("relaxed-sandbox");
              setVariantNote(VARIANT_LABELS["relaxed-sandbox"]);
            }}
            className="rounded-lg border border-amber-300/40 bg-amber-950/70 px-2.5 py-1.5 text-xs text-amber-50"
          >
            B: Relaxed sandbox
          </button>
          <button
            type="button"
            onClick={() => {
              setVariantNote(
                `${VARIANT_LABELS["top-level"]}: ${openTopLevel() === "tab" ? "opened new tab" : "opened same window"}`
              );
            }}
            className="rounded-lg border border-amber-300/40 bg-amber-950/70 px-2.5 py-1.5 text-xs text-amber-50"
          >
            C: Top-level open
          </button>
          {variantNote ? (
            <span data-embed-test-note="" className="text-xs text-amber-100">
              {variantNote}
            </span>
          ) : null}
        </div>
      ) : null}
      <div className="relative min-h-0 w-full flex-1">
        {showFrame ? (
          <iframe
            key={`${activeVariant}:${selected.usingProxy ? "proxy" : "direct"}`}
            ref={watchMessages}
            src={frameSrc}
            title="Embed playback"
            loading="eager"
            className="absolute inset-0 z-[20] h-full w-full border-0 bg-black"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            referrerPolicy="no-referrer"
            {...(activeVariant === "default"
              ? {}
              : {
                  sandbox: frameAttrs.sandbox,
                  referrerPolicy: frameAttrs.referrerPolicy,
                })}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            onLoad={() => {
              setLoadedSrc(src);
              armStallTimer();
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
        {stallVisible && !failed && braveMobile ? (
          <div
            role="dialog"
            aria-label={BRAVE_SETUP_TITLE}
            data-embed-stall=""
            data-embed-brave-sheet=""
            className="absolute inset-x-0 bottom-0 z-[23] rounded-t-3xl border-t border-white/15 bg-zinc-950 px-5 pt-5 pb-7 text-white shadow-2xl"
          >
            <div className="mx-auto flex max-w-md flex-col gap-3">
              <div className="mx-auto h-1 w-10 rounded-full bg-white/20" />
              <h2 className="text-base font-semibold tracking-tight">
                {BRAVE_SETUP_TITLE}
              </h2>
              <p className="text-sm text-white/75">{BRAVE_SETUP_BODY}</p>
              <div className="mt-1 flex items-center gap-2.5">
                <button
                  type="button"
                  data-embed-brave-continue=""
                  onClick={openSameTab}
                  className="flex-1 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-white/90"
                >
                  Continue
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/15"
                >
                  Back
                </button>
              </div>
            </div>
          </div>
        ) : null}
        {stallVisible && !failed && !braveMobile ? (
          <div
            role="status"
            data-embed-stall=""
            className="absolute inset-x-3 bottom-4 z-[23] mx-auto flex max-w-md flex-col gap-2 rounded-2xl border border-white/15 bg-black/85 px-4 py-3 text-sm text-white shadow-lg"
          >
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                data-embed-open-player="stall"
                onClick={openTopLevel}
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3 py-2 text-sm font-semibold text-black hover:bg-white/90"
              >
                <ExternalLink className="size-4" aria-hidden />
                Having trouble? Open player
              </button>
              <button
                type="button"
                onClick={onBack}
                className="rounded-xl bg-white/10 px-3 py-2 text-sm font-medium hover:bg-white/15"
              >
                Back
              </button>
            </div>
            <a
              href={directFrameSrc}
              referrerPolicy="no-referrer"
              data-embed-open-same=""
              className="text-xs text-white/70 underline"
            >
              Or open it in this tab (use your browser&apos;s Back to return)
            </a>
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
