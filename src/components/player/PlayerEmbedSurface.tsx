"use client";

import { ArrowLeft, Maximize2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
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
import { PROVIDER_LOAD_TIMEOUT_MS } from "@/lib/provider-playback-reducer";
import {
  EMBED_STALL_TIMEOUT_MS,
  EMBED_STALL_TITLE,
  embedFrameAttrs,
  embedStallOverlayVisible,
  embedStallShouldAutoRetry,
  embedTestPanelVisible,
  selectEmbedFrameSrc,
  syncEmbedTestSessionFlag,
  type EmbedFrameVariant,
} from "@/lib/stream-sources/embed-fallback";

const PROVIDER_EMBED_SANDBOX =
  "allow-scripts allow-same-origin allow-forms allow-presentation";

type PlayerEmbedSurfaceProps = {
  src: string;
  proxySrc?: string | null;
  sourceName?: string | null;
  muted?: boolean;
  autoplay?: boolean;
  /** Sources catalog provider queue — tighter load timeout + optimizing copy. */
  catalogProviderMode?: boolean;
  embedSandbox?: boolean;
  onBack: () => void;
  onFullscreen: () => void;
  onPlaybackFailed?: () => void;
  onTryAnotherSource?: () => void;
  onProviderLoadOptimizing?: () => void;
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

const VARIANT_LABELS: Record<EmbedFrameVariant, string> = {
  default: "Default embed",
  "no-sandbox": "Variant A: sandbox removed",
  "relaxed-sandbox": "Variant B: relaxed sandbox, referrer sent",
};

export function PlayerEmbedSurface({
  src,
  proxySrc,
  sourceName,
  muted = false,
  autoplay = true,
  catalogProviderMode = false,
  embedSandbox = true,
  onBack,
  onFullscreen,
  onPlaybackFailed,
  onTryAnotherSource,
  onProviderLoadOptimizing,
  onEmbedProgress,
  onEmbedStarted,
}: PlayerEmbedSurfaceProps) {
  const nativeTv = useNativeTvUa();
  const frameRef = useRef<HTMLIFrameElement | null>(null);
  const [loadedSrc, setLoadedSrc] = useState<string | null>(null);
  const [failedSrc, setFailedSrc] = useState<string | null>(null);
  const [progressedSrc, setProgressedSrc] = useState<string | null>(null);
  const [stallSrc, setStallSrc] = useState<string | null>(null);
  const [stallRetryCount, setStallRetryCount] = useState(0);
  const [embedRetryNonce, setEmbedRetryNonce] = useState(0);
  const [inView, setInView] = useState(false);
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
    activeVariant,
  });
  const frameSrc = selected.src;
  const mixedBlocked =
    !selected.usingProxy &&
    typeof window !== "undefined" &&
    embedMixedContentBlocked(src, window.location.protocol);
  const loaded = loadedSrc === src;
  const failed = failedSrc === src;
  const progressed = progressedSrc === src;
  const stallElapsed = stallSrc === src;
  const frameAttrs = embedFrameAttrs(activeVariant);
  const stallVisible = embedStallOverlayVisible({
    loaded,
    progressed,
    stallElapsed,
    mixedBlocked,
    stallRetryCount,
  });

  const stallTimerRef = useRef<number | null>(null);
  const stallRetryCountRef = useRef(0);
  const progressedForSrcRef = useRef(false);
  const messageCleanupRef = useRef<(() => void) | null>(null);

  const clearStallTimer = () => {
    if (stallTimerRef.current != null) {
      window.clearTimeout(stallTimerRef.current);
      stallTimerRef.current = null;
    }
  };

  const remountEmbed = () => {
    clearStallTimer();
    progressedForSrcRef.current = false;
    setStallSrc(null);
    setLoadedSrc(null);
    setProgressedSrc(null);
    setEmbedRetryNonce((n) => n + 1);
  };

  const armStallTimer = () => {
    clearStallTimer();
    stallTimerRef.current = window.setTimeout(() => {
      if (progressedForSrcRef.current) return;
      if (
        embedStallShouldAutoRetry({
          stallElapsed: true,
          progressed: false,
          stallRetryCount: stallRetryCountRef.current,
        })
      ) {
        stallRetryCountRef.current = 1;
        setStallRetryCount(1);
        remountEmbed();
        return;
      }
      setStallSrc(src);
    }, EMBED_STALL_TIMEOUT_MS);
  };

  const bindFrame = useMemo(
    () => (node: HTMLIFrameElement | null) => {
      frameRef.current = node;
      if (!node) {
        messageCleanupRef.current?.();
        messageCleanupRef.current = null;
      }
    },
    []
  );

  const attachFrameListeners = (node: HTMLIFrameElement) => {
    messageCleanupRef.current?.();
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
        progressedForSrcRef.current = true;
        clearStallTimer();
        setProgressedSrc(src);
        if (!started) {
          started = true;
          onEmbedStarted?.();
        }
      }
    };
    window.addEventListener("message", onMessage);
    const loadMs = catalogProviderMode
      ? PROVIDER_LOAD_TIMEOUT_MS
      : LOAD_TIMEOUT_MS;
    const loadTimer = window.setTimeout(() => {
      if (progressedForSrcRef.current) return;
      onProviderLoadOptimizing?.();
      setFailedSrc(src);
      onPlaybackFailed?.();
    }, loadMs);
    messageCleanupRef.current = () => {
      window.removeEventListener("message", onMessage);
      window.clearTimeout(loadTimer);
    };
  };

  const observeStage = (node: HTMLDivElement | null) => {
    if (!node) return;
    setTestRequested(syncEmbedTestSessionFlag(window.location.search));
    if (nativeTv || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }
    const observer = new IntersectionObserver((entries) => {
      setInView(entries.some((entry) => entry.isIntersecting));
    });
    observer.observe(node);
    return () => observer.disconnect();
  };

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
            key={`${activeVariant}:${selected.usingProxy ? "proxy" : "direct"}:${embedRetryNonce}`}
            ref={bindFrame}
            src={frameSrc}
            title="Embed playback"
            loading="eager"
            className="absolute inset-0 z-[20] h-full w-full border-0 bg-black"
            {...(testPanel
              ? activeVariant === "default"
                ? {
                    sandbox: "allow-scripts allow-same-origin allow-presentation",
                    referrerPolicy: "no-referrer" as const,
                  }
                : {
                    sandbox: frameAttrs.sandbox,
                    referrerPolicy: frameAttrs.referrerPolicy,
                  }
              : catalogProviderMode
                ? {
                    ...(embedSandbox ? { sandbox: PROVIDER_EMBED_SANDBOX } : {}),
                    referrerPolicy: "strict-origin-when-cross-origin" as const,
                  }
                : {
                    sandbox: "allow-scripts allow-same-origin allow-presentation",
                    referrerPolicy: "no-referrer" as const,
                  })}
            allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
            allowFullScreen
            onLoad={() => {
              progressedForSrcRef.current = false;
              const node = frameRef.current;
              if (node) attachFrameListeners(node);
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
        {stallVisible && !failed ? (
          <div
            role="dialog"
            aria-label={EMBED_STALL_TITLE}
            data-embed-stall=""
            className="absolute inset-0 z-[23] grid place-items-center bg-black/80 px-6"
          >
            <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-2xl border border-white/15 bg-zinc-950/95 p-5 text-white shadow-2xl">
              <h2 className="text-base font-semibold tracking-tight">
                {EMBED_STALL_TITLE}
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-embed-stall-retry=""
                  onClick={() => {
                    stallRetryCountRef.current = 0;
                    setStallRetryCount(0);
                    remountEmbed();
                  }}
                  className="rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-black hover:bg-white/90"
                >
                  Retry
                </button>
                {onTryAnotherSource ? (
                  <button
                    type="button"
                    data-embed-stall-next-source=""
                    onClick={onTryAnotherSource}
                    className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/15"
                  >
                    Try another source
                  </button>
                ) : null}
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
      </div>
      {!mixedBlocked && !loaded ? (
        <span className="sr-only" data-embed-loading="">
          Loading embed
        </span>
      ) : null}
    </div>
  );
}