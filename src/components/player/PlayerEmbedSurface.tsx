"use client";

import { ArrowLeft, ExternalLink, Maximize2 } from "lucide-react";
import { useMemo, useRef, useState } from "react";
import { TvFocusRoot } from "@/components/tv/TvFocusRoot";
import { useNativeTvUa } from "@/components/TvBrowserProvider";
import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import { EMBED_STAGE_DATA_ATTR } from "@/lib/player-embed-compositing";
import {
  clearEmbedSourceChallenged,
  markEmbedSourceChallenged,
} from "@/lib/stream-sources/embed-challenged-storage";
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
  EMBED_NEW_TAB_PANEL_TITLE,
  EMBED_NEW_TAB_PRIMARY_LABEL,
  EMBED_STALL_TIMEOUT_MS,
  EMBED_STALL_TITLE,
  EMBED_TRY_IN_PLAYER_LABEL,
  embedFrameAttrs,
  isEmbedSourceChallengedForPlayback,
  pickEmbedNewTabOpenUrl,
  tryEmbedProxyChallengedHandoff,
  embedStallOverlayVisible,
  embedStallShouldAutoRetry,
  embedTestPanelVisible,
  resolveEmbedPlaybackMode,
  syncEmbedTestSessionFlag,
  type EmbedFrameVariant,
} from "@/lib/stream-sources/embed-fallback";

type PlayerEmbedSurfaceProps = {
  src: string;
  proxySrc?: string | null;
  embedSourceId?: string | null;
  embedNewTabUrl?: string | null;
  sourceName?: string | null;
  muted?: boolean;
  autoplay?: boolean;
  onBack: () => void;
  onFullscreen: () => void;
  onPlaybackFailed?: () => void;
  onTryAnotherSource?: () => void;
  onEmbedProgress?: (seconds: number) => void;
  onEmbedStarted?: () => void;
};

export function embedMixedContentBlocked(
  src: string,
  pageProtocol: string
): boolean {
  return pageProtocol === "https:" && /^\s*http:\/\//i.test(src);
}

export function openEmbedPlaybackInNewTab(url: string): void {
  try {
    window.open(url, "_blank", "noopener,noreferrer");
  } catch {
    /* ignore */
  }
}

const LOAD_TIMEOUT_MS = 15_000;

const VARIANT_LABELS: Record<EmbedFrameVariant, string> = {
  default: "Default embed",
  "no-sandbox": "Variant A: sandbox removed",
  "relaxed-sandbox": "Variant B: relaxed sandbox, referrer sent",
};

function EmbedNewTabPanel(props: {
  sourceName?: string | null;
  nativeTv: boolean;
  handoffDelayMs: number | null;
  playUrl: string | null;
  onPlayInNewTab: () => void;
  onTryAgainInPlayer?: () => void;
  onTryAnotherSource?: () => void;
  onBack: () => void;
}) {
  const body = (
    <div
      data-embed-new-tab-panel=""
      className="absolute inset-0 z-[24] grid place-items-center bg-gradient-to-b from-zinc-950 via-black to-black px-6"
    >
      <div className="mx-auto flex w-full max-w-lg flex-col gap-5 rounded-2xl border border-white/10 bg-zinc-950/90 p-6 text-white shadow-2xl backdrop-blur-sm">
        <div className="space-y-2 text-center sm:text-left">
          <h2 className="text-lg font-semibold tracking-tight">
            {EMBED_NEW_TAB_PANEL_TITLE}
          </h2>
          <p className="text-sm text-white/70 leading-relaxed">
            This provider protects playback with a browser check that cannot
            complete inside Streamly&apos;s player. Open the provider page in a
            new tab to watch
            {props.sourceName ? ` via ${props.sourceName}` : ""}.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <button
            type="button"
            data-embed-new-tab-play=""
            autoFocus={props.nativeTv}
            onClick={props.onPlayInNewTab}
            disabled={!props.playUrl}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-white px-5 py-3 text-sm font-semibold text-black hover:bg-white/90 focus-ring disabled:opacity-50"
          >
            <ExternalLink className="size-4" aria-hidden />
            {EMBED_NEW_TAB_PRIMARY_LABEL}
          </button>
          {props.onTryAnotherSource ? (
            <button
              type="button"
              data-embed-new-tab-next=""
              onClick={props.onTryAnotherSource}
              className="rounded-xl bg-white/10 px-5 py-3 text-sm font-medium text-white hover:bg-white/15 focus-ring"
            >
              Try another source
            </button>
          ) : null}
          <button
            type="button"
            data-embed-new-tab-back=""
            onClick={props.onBack}
            className="rounded-xl bg-white/10 px-5 py-3 text-sm font-medium text-white hover:bg-white/15 focus-ring"
          >
            Back
          </button>
        </div>
        {props.onTryAgainInPlayer ? (
          <button
            type="button"
            data-embed-try-in-player=""
            onClick={props.onTryAgainInPlayer}
            className="text-center text-sm text-white/60 underline-offset-2 hover:text-white/80 hover:underline focus-ring rounded sm:text-left"
          >
            {EMBED_TRY_IN_PLAYER_LABEL}
          </button>
        ) : null}
        {props.handoffDelayMs != null ? (
          <p
            className="sr-only"
            data-embed-handoff-delay-ms=""
            aria-hidden
          >
            {props.handoffDelayMs}
          </p>
        ) : null}
      </div>
    </div>
  );

  if (props.nativeTv) {
    return (
      <TvFocusRoot className="absolute inset-0 z-[24]" autoFocus>
        {body}
      </TvFocusRoot>
    );
  }
  return body;
}

export function PlayerEmbedSurface({
  src,
  proxySrc,
  embedSourceId,
  embedNewTabUrl,
  sourceName,
  muted = false,
  autoplay = true,
  onBack,
  onFullscreen,
  onPlaybackFailed,
  onTryAnotherSource,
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
  const [handoffPanelActive, setHandoffPanelActive] = useState(false);
  const [handoffDelayMs, setHandoffDelayMs] = useState<number | null>(null);
  const [proxyRetrySrc, setProxyRetrySrc] = useState<string | null>(null);
  const isAdmin = useStreamlyAdmin().data === true;
  const directFrameSrc = applyEmbedPreferencePlaceholders(src, { autoplay, muted });
  const filledProxySrc = proxySrc
    ? applyEmbedPreferencePlaceholders(proxySrc, { autoplay, muted })
    : null;
  const playbackSourceId = embedSourceId ?? null;
  const newTabOpenUrl = pickEmbedNewTabOpenUrl({
    embedNewTabUrl,
    directSrc: directFrameSrc,
  });
  const forceProxyRetry = proxyRetrySrc === src;
  const sourceChallengedPersisted = isEmbedSourceChallengedForPlayback(
    playbackSourceId
  );
  const sourceChallenged =
    !forceProxyRetry &&
    (sourceChallengedPersisted || handoffPanelActive);
  const testPanel = embedTestPanelVisible({ requested: testRequested, isAdmin });
  const activeVariant: EmbedFrameVariant = testPanel ? variant : "default";
  const playbackMode = resolveEmbedPlaybackMode({
    proxySrc: filledProxySrc,
    activeVariant,
    sourceChallenged,
    forceProxyRetry,
  });
  const usingProxy = playbackMode === "iframe-proxy";
  const frameSrc = usingProxy ? filledProxySrc! : directFrameSrc;
  const mixedBlocked =
    playbackMode === "iframe-direct" &&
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
  const proxyHandoffCleanupRef = useRef<(() => void) | null>(null);
  const proxyRespondedAtRef = useRef<number | null>(null);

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

  const attachProxyHandoffListener = () => {
    proxyHandoffCleanupRef.current?.();
    if (typeof window === "undefined" || !usingProxy || !filledProxySrc) return;
    const proxyOrigin = embedOriginFromUrl(
      filledProxySrc,
      window.location.origin
    );
    const onMessage = (event: MessageEvent) => {
      const handled = tryEmbedProxyChallengedHandoff({
        event,
        proxyOrigin,
        frameWindow: frameRef.current?.contentWindow,
        expectedSourceId: playbackSourceId,
        proxyRespondedAtMs: proxyRespondedAtRef.current,
        nowMs: Date.now(),
      });
      if (!handled || !playbackSourceId) return;
      markEmbedSourceChallenged(playbackSourceId);
      if (handled.delayMs != null) setHandoffDelayMs(handled.delayMs);
      setHandoffPanelActive(true);
      clearStallTimer();
    };
    window.addEventListener("message", onMessage);
    proxyHandoffCleanupRef.current = () =>
      window.removeEventListener("message", onMessage);
  };

  const bindFrame = useMemo(
    () => (node: HTMLIFrameElement | null) => {
      frameRef.current = node;
      if (!node) {
        messageCleanupRef.current?.();
        messageCleanupRef.current = null;
        proxyHandoffCleanupRef.current?.();
        proxyHandoffCleanupRef.current = null;
        return;
      }
      if (usingProxy && filledProxySrc) {
        attachProxyHandoffListener();
      }
    },
    [usingProxy, filledProxySrc, playbackSourceId]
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
    const loadTimer = window.setTimeout(() => {
      setLoadedSrc((current) => {
        if (current !== src) {
          setFailedSrc(src);
          onPlaybackFailed?.();
        }
        return current;
      });
    }, LOAD_TIMEOUT_MS);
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

  const showFrame = !mixedBlocked && inView && playbackMode !== "new-tab-panel";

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
        {playbackMode !== "new-tab-panel" ? (
          <button
            type="button"
            onClick={onFullscreen}
            className="inline-flex items-center gap-1.5 rounded-xl bg-black/65 border border-white/15 px-3 py-2 text-sm text-white hover:bg-black/80"
            aria-label="Fullscreen"
          >
            <Maximize2 className="size-4" aria-hidden />
            Fullscreen
          </button>
        ) : null}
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
        {playbackMode === "new-tab-panel" ? (
          <EmbedNewTabPanel
            sourceName={sourceName}
            nativeTv={nativeTv}
            handoffDelayMs={handoffDelayMs}
            playUrl={newTabOpenUrl}
            onPlayInNewTab={() => {
              if (newTabOpenUrl) openEmbedPlaybackInNewTab(newTabOpenUrl);
            }}
            onTryAgainInPlayer={
              playbackSourceId && filledProxySrc
                ? () => {
                    clearEmbedSourceChallenged(playbackSourceId);
                    setProxyRetrySrc(src);
                    setHandoffPanelActive(false);
                    setHandoffDelayMs(null);
                    setEmbedRetryNonce((n) => n + 1);
                  }
                : undefined
            }
            onTryAnotherSource={onTryAnotherSource}
            onBack={onBack}
          />
        ) : null}
        {showFrame ? (
          <iframe
            key={`${activeVariant}:${usingProxy ? "proxy" : "direct"}:${embedRetryNonce}`}
            ref={bindFrame}
            src={frameSrc}
            title="Embed playback"
            loading="eager"
            className="absolute inset-0 z-[20] h-full w-full border-0 bg-black"
            {...(frameAttrs.sandbox ? { sandbox: frameAttrs.sandbox } : {})}
            referrerPolicy={frameAttrs.referrerPolicy}
            allow="autoplay; fullscreen; picture-in-picture; encrypted-media"
            allowFullScreen
            onLoad={() => {
              if (usingProxy) {
                proxyRespondedAtRef.current = Date.now();
              }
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
        {stallVisible && !failed && playbackMode !== "new-tab-panel" ? (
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
                  data-embed-stall-open-tab=""
                  onClick={() => {
                    if (newTabOpenUrl) openEmbedPlaybackInNewTab(newTabOpenUrl);
                  }}
                  className="rounded-xl bg-white/10 px-4 py-2.5 text-sm font-medium text-white hover:bg-white/15"
                >
                  Open in new tab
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
      </div>
      {!mixedBlocked && !loaded && playbackMode !== "new-tab-panel" ? (
        <span className="sr-only" data-embed-loading="">
          Loading embed
        </span>
      ) : null}
    </div>
  );
}