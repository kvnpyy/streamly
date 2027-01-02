"use client";

import { mobileShellMediaQuery } from "@/lib/shell-layout";
import { cn, formatTime } from "@/lib/utils";
import { useShortEPG, useFullEPG, decodeEpgText } from "@/lib/hooks";
import { pickHeaderNowListing } from "@/lib/epg-text";
import {
  epgListingsHaveParsableTimes,
} from "@/lib/epg-time";
import {
  buildImageProxy,
  buildImageProxyAbsolute,
} from "@/lib/image-proxy";
import {
  buildCastMediaDescriptor,
  buildTvSafeStreamCopyUrl,
} from "@/lib/cast-media-url";
import {
  extractStreamProxyUpstream,
  playbackUrlUsesLiveBrowserTranscode,
  withLiveBrowserTranscode,
  withLiveCopyRemux,
  withLiveHlsCompatMse,
} from "@/lib/stream-url";
import { isPhoneLiveClient } from "@/lib/live-web-ts";
import {
  appendVodTranscodeHls,
  buildInitialVodPlaybackUrl,
  buildVodTranscodeRetryUrl,
  buildVodTranscodeSeekUrl,
  vodPlaybackUrlWithoutReset,
  canVodTranscodeProxyUrl,
  isVodTranscodeEnabledClient,
  playbackUrlUsesVodTranscode,
  vodNeedsServerTranscodePrep,
  warmVodTranscodePlay,
  warmSeriesPlaylistNeighbor,
  releaseVodTranscodeWarm,
  vodPlaybackOverrideApplies,
} from "@/lib/vod-transcode-url";
import {
  quantizeTranscodeSeekSec,
  transcodeSeekNeedsServerRestart as transcodeSeekNeedsServerRestartPolicy,
} from "@/lib/vod-transcode-seek-policy";
import { resolveEffectiveVodDuration } from "@/lib/vod-seek-scrub";
import { nextEpisodeWarmAllowed } from "@/lib/vod-next-warm";
import {
  sameChapterMarkers,
  type ParsedVodChapters,
} from "@/lib/vod-chapter-markers";
import { humanizePlaybackErrorResponse } from "@/lib/playback-error-message";
import { startupFailureStillApplies } from "@/lib/playback-recovered";
import { focusIptvExpiredSubscriptionCta } from "@/lib/iptv-expired-overlay-focus";
import {
  beginManualSubscriptionRecheck,
  getIptvSubscriptionGateSnapshot,
  subscribeIptvSubscriptionGate,
} from "@/lib/iptv-subscription-gate";
import { IptvSubscriptionExpiredOverlay } from "@/components/player/IptvSubscriptionExpiredOverlay";
import { waitForVodTranscodePlaylistReady } from "@/lib/vod-transcode-http";
import { TvPlayerRemoteHints } from "@/components/TvPlayerRemoteHints";
import { VodPrepareOverlay } from "@/components/VodPrepareOverlay";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { PLAYER_EMBED_PLAYBACK_ROOT_CLASS } from "@/lib/player-embed-compositing";
import { useAuth } from "@/store/auth";
import { useMovieCollection } from "@/hooks/use-movie-collection";
import { buildMoviePlayUrl } from "@/lib/xtream";
import { usePlayer, type PlayerSource } from "@/store/player";
import { recordCatalogSourcesPlayback } from "@/lib/catalog-sources-playback-recent";
import {
  applyVodResumePersist,
  decidePassiveVodResumePersist,
  decideVodResumePersist,
  playableStoredVodResumeSec,
  type VodTimelineHold,
  vodResumeStorageKey,
} from "@/lib/player-vod-resume";
import {
  vodSeekPlayheadLanded,
  vodSeekShouldReloadPipeline,
  vodSeekTargetBuffered,
  VOD_SEEK_LAND_MAX_TRIES,
  VOD_SEEK_LAND_RETRY_MS,
  VOD_SEEK_RESTART_SETTLE_MS,
  VOD_SEEK_SUPPRESS_TIP_PERSIST_MS,
} from "@/lib/player-vod-seek-land";
import { browseAccountKey, usePrefs } from "@/store/preferences";
import {
  buildSortedEpgRows,
  useTickingClockMs,
  type PlayerEpgListing,
} from "@/components/player/PlayerEpgSchedule";
import { useHlsRuntime } from "@/hooks/use-hls-runtime";
import { usePlayerCast } from "@/hooks/player/use-player-cast";
import { usePlayerLiveSupplements } from "@/hooks/player/use-player-live-supplements";
import { usePlayerPageLifecycle } from "@/hooks/player/use-player-page-lifecycle";
import { usePlayerPlaybackPipeline } from "@/hooks/player/use-player-playback-pipeline";
import { usePlayerSidecarSubtitles } from "@/hooks/player/use-player-sidecar-subtitles";
import { usePlayerStallEscalation } from "@/hooks/player/use-player-stall-escalation";
import { usePlayerVideoEvents } from "@/hooks/player/use-player-video-events";
import { useTvLiveFreezeWatchdog } from "@/hooks/player/use-tv-live-freeze-watchdog";
import { usePlayerVodResume } from "@/hooks/player/use-player-vod-resume";
import { usePlayerAutoplayNext } from "@/hooks/player/use-player-autoplay-next";
import { getSeriesNextEpisode } from "@/lib/player-autoplay-next";
import { usePlayerVodCues } from "@/hooks/player/use-player-vod-cues";
import { PlayerEmbedSurface } from "@/components/player/PlayerEmbedSurface";
import { PlayerProviderControls } from "@/components/player/PlayerProviderControls";
import type { ProviderPlaybackEvent } from "@/lib/provider-playback-reducer";
import { advancePlaybackFallbackWithToast } from "@/lib/player-playback-fallback";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import type { PlayerAudioTrack } from "@/lib/player-audio-tracks";
import {
  normalizePlaybackSpeed,
  readPreferredPlaybackSpeed,
  writePreferredPlaybackSpeed,
} from "@/lib/player-playback-speed";
import { PlayerAutoplayNextOverlay } from "@/components/player/PlayerAutoplayNextOverlay";
import { PlayerSkipIntroButton } from "@/components/player/PlayerSkipIntroButton";
import { PlayerSeekBar } from "@/components/player/PlayerSeekBar";
import { PlayerStallOverlay } from "@/components/player/PlayerStallOverlay";
import { AnimatePresence, motion, useIsPresent } from "framer-motion";
import type Hls from "hls.js";
import type { Level } from "hls.js";
import {
  chromiumWalletExtensionPlaybackHint,
  isAppleMobileWebKitDevice,
  isChromiumBasedDesktopBrowser,
  isSafariFamilyWithoutChromium,
} from "@/lib/browser";
import {
  applyElementMuted,
  playerChromeShowsMuted,
} from "@/lib/player-element-mute";
import {
  applyGentleLiveHlsRecovery,
  applySoftLiveHlsRecovery,
  applyTvLiveFreezeAction,
  recoverTvLiveMedia,
  hlsRenditionLabel,
  liveBrowserTranscodeFailedMessage,
  maxSafeLevelIndex,
  reloadTvLiveAtPlayhead,
  shouldOfferLiveBrowserTranscode,
} from "@/lib/live-hls-playback";
import {
  isPictureInPictureSupported,
  toggleVideoPictureInPicture,
} from "@/lib/picture-in-picture";
import {
  beginLivePlaybackSession,
  endLivePlaybackSession,
  playbackBreadcrumb,
} from "@/lib/playback-telemetry";
import {
  bufferBucketForVideo,
  reportUxPlayPause,
  reportUxSeekOutcome,
  reportUxSeekStart,
} from "@/lib/ux-frustration-telemetry";
import { detachVideoElement, resetVideoElement, safeVideoPlay, voidSafeVideoPlay } from "@/lib/video-play";
import { pauseVideoElement } from "@/lib/player-teardown";
import { isAmazonSilkUserAgent, isTvOrSilkUserAgent } from "@/lib/tv-user-agent";
import { tvLiveFullscreenResumeAction } from "@/lib/live-tv-freeze-recovery";
import {
  isPlayPauseShortcutKey,
  isPlayerControlKeyboardTarget,
  isRemoteActivateKey,
  liveChannelFlipKeyDelta,
  vodArrowSeekDeltaSec,
} from "@/lib/player-control-target";
import { isLivingRoomPlaybackClient } from "@/lib/tv-playback-tune";
import {
  CalendarClock,
  Check,
  ChevronUp,
  ChevronDown,
  Copy,
  Info,
  Maximize2,
  Minimize2,
  PanelBottomClose,
  Pause,
  Play,
  PictureInPicture,
  RotateCcw,
  RotateCw,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";

const PlayerEpgDrawer = dynamic(
  () =>
    import("@/components/player/PlayerEpgDrawer").then((m) => m.PlayerEpgDrawer),
  { ssr: false }
);

const PlayerControlMenus = dynamic(
  () =>
    import("@/components/player/PlayerControlMenus").then(
      (m) => m.PlayerControlMenus
    ),
  { ssr: false }
);

type SubtitleTrack = {
  id: number; // -1 = off; HLS uses 0…n; native/sidecar use 1000 + textTrack index
  label: string;
  lang?: string;
  source: "hls" | "native" | "sidecar";
};

const NATIVE_SUBTITLE_ID_BASE = 1000;

/**
 * Brave on iPhone/iPad (WKWebView). Apple only wires reliable native video fullscreen to Safari;
 * third-party browsers often get a no-op from `webkitEnterFullscreen` / presentation mode.
 */
function isBraveOnAppleMobile(): boolean {
  if (typeof navigator === "undefined") return false;
  if (!isAppleMobileWebKitDevice()) return false;
  return /\bBrave\b/i.test(navigator.userAgent || "");
}

/** iOS WebKit — native video fullscreen; Fullscreen API on a div often unsupported on iPhone. */
type VideoWebKit = HTMLVideoElement & {
  webkitSupportsFullscreen?: boolean;
  webkitEnterFullscreen?: () => void;
  webkitExitFullscreen?: () => void;
  /** Preferred on some WKWebView builds (Brave iOS) when webkitEnterFullscreen is flaky. */
  webkitSetPresentationMode?: (mode: "inline" | "fullscreen") => void;
  webkitPresentationMode?: string;
  webkitShowPlaybackTargetPicker?: () => void;
  webkitCurrentPlaybackTargetIsWireless?: boolean;
};

function requestDomFullscreen(target: Element): void {
  const el = target as Element & {
    requestFullscreen?: () => Promise<void>;
    webkitRequestFullscreen?: () => Promise<void> | void;
    msRequestFullscreen?: () => Promise<void> | void;
  };
  const fn =
    el.requestFullscreen?.bind(el) ??
    el.webkitRequestFullscreen?.bind(el) ??
    el.msRequestFullscreen?.bind(el);
  if (!fn) return;
  void Promise.resolve(fn()).catch(() => {
    /* noop */
  });
}

/** Stop TV remotes from bubbling OK/Space to the global play/pause shortcut. */
function swallowRemoteActivateKeys(e: React.KeyboardEvent) {
  if (isRemoteActivateKey(e.key)) e.stopPropagation();
}

function swallowControlPointer(e: React.SyntheticEvent) {
  e.stopPropagation();
}

const flipControlActivateGateMs = 350;
let lastFlipControlActivateAt = 0;

/** TV browsers often skip `click`; pointer-up + OK still zaps immediately. */
function activateFlipControl(
  e: React.SyntheticEvent,
  action: () => void
) {
  e.stopPropagation();
  if ("preventDefault" in e && typeof e.preventDefault === "function") {
    e.preventDefault();
  }
  const now = Date.now();
  if (now - lastFlipControlActivateAt < flipControlActivateGateMs) return;
  lastFlipControlActivateAt = now;
  action();
}

function useMobileShellViewport(): boolean {
  return useSyncExternalStore(
    (onStoreChange) => {
      if (typeof window === "undefined") return () => {};
      const mq = window.matchMedia(mobileShellMediaQuery());
      mq.addEventListener("change", onStoreChange);
      return () => mq.removeEventListener("change", onStoreChange);
    },
    () =>
      typeof window !== "undefined" &&
      window.matchMedia(mobileShellMediaQuery()).matches,
    () => false
  );
}

/** Direct child of `AnimatePresence` — disable hit-testing while exit animation runs. */
function PlayerBackdrop({
  instantTransition,
  children,
}: {
  instantTransition: boolean;
  children: React.ReactNode;
}) {
  const isPresent = useIsPresent();
  return (
    <motion.div
      initial={instantTransition ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={instantTransition ? undefined : { opacity: 0 }}
      transition={{ duration: instantTransition ? 0 : 0.18 }}
      className={cn(
        "fixed inset-0 z-[130] bg-black flex flex-col sm:flex-row items-stretch sm:items-center justify-center p-0 sm:p-6 min-h-0 touch-manipulation",
        !isPresent && "pointer-events-none"
      )}
    >
      {children}
    </motion.div>
  );
}

export function PlayerOverlay() {
  const { current, open, close, flip, play, playlist, index, tryNextPlaybackFallback } = usePlayer();
  const hlsRuntime = useHlsRuntime(open);
  const tvBrowser = useTvBrowser();
  const livingRoomPlayback = useMemo(() => {
    if (tvBrowser) return true;
    if (typeof navigator === "undefined") return false;
    return isLivingRoomPlaybackClient(navigator.userAgent);
  }, [tvBrowser]);
  const silkLikeClient = useMemo(() => {
    if (typeof navigator === "undefined") return false;
    return isAmazonSilkUserAgent(navigator.userAgent || "");
  }, []);
  const mobileShellViewport = useMobileShellViewport();
  const mobileLikeViewport = useMemo(() => {
    return tvBrowser || silkLikeClient || mobileShellViewport;
  }, [tvBrowser, silkLikeClient, mobileShellViewport]);
  const chromiumDesktopClient = useMemo(() => {
    if (typeof navigator === "undefined") return false;
    return isChromiumBasedDesktopBrowser();
  }, []);
  /**
   * iPhone/iPad: element volume is hardware-owned, and a transformed ancestor
   * lets the `<video>` compositor sit above the controls and swallow taps.
   */
  const appleMobileWebKit = useMemo(() => isAppleMobileWebKitDevice(), []);
  const canFlip = !!playlist && playlist.items.length > 1;
  /** Live channel flip or series episode flip (↑/↓ and toolbar buttons). */
  const flipWithArrowKeys =
    canFlip &&
    !!current &&
    (current.kind === "live" || current.kind === "series");
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  /** Lower-third horizontal drag scrubs VOD; tap still toggles play/pause. */
  const vodGestureStripRef = useRef<HTMLDivElement | null>(null);
  const vodScrubPointerRef = useRef<{
    pointerId: number;
    startX: number;
    startTime: number;
    moved: boolean;
  } | null>(null);
  const hlsRef = useRef<InstanceType<typeof Hls> | null>(null);
  /** ffprobe duration for in-progress VOD transcode HLS (video.duration is often NaN until encode finishes). */
  const vodDurationHintRef = useRef(0);
  /** Absolute timeline: where the current HLS playlist begins in the source file. */
  const vodStartOffsetRef = useRef(0);
  /** Furthest relative playhead — kept across a 502 so a snap cannot restart at 0. */
  const vodPlayheadHighWaterRef = useRef(0);
  /**
   * Title just changed. `<video>.currentTime` can still be the previous episode
   * until the next file loads; snap-restore must not seek that clock.
   */
  const vodOutgoingPlayheadRef = useRef(false);
  /** How many seconds of media exist in the current transcode playlist. */
  const vodEncodedSecRef = useRef(0);
  const vodSeekRestartTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  /** Survives transcode seek reload — consumed by pipeline / prep reset effects. */
  const vodTimelineHoldRef = useRef<VodTimelineHold | null>(null);
  const providerPlaybackDispatchRef =
    useRef<(event: ProviderPlaybackEvent) => void>(() => {});
  const embedPlayheadSecRef = useRef(0);
  const episodeIdentityRef = useRef<string | null>(null);
  /** Blocks initial resume from re-firing after a user seek or transcode URL swap. */
  const vodResumeLockedRef = useRef(false);
  /** While true, ignore video timeupdate → UI time (prevents seek-bar snap-back). */
  const vodScrubbingRef = useRef(false);
  /** Until this timestamp, tip timeupdate must not overwrite resume after a scrub. */
  const vodSeekSuppressTipPersistUntilRef = useRef(0);
  /** Cancels in-flight scrub land verification when a newer seek starts. */
  const vodSeekLandGenRef = useRef(0);
  const playbackTimeRef = useRef(0);
  const [vodTotalSec, setVodTotalSec] = useState(0);
  /** `<video>.duration` — transcode EVENT playlists often have this before ffprobe. */
  const [mediaClockSec, setMediaClockSec] = useState(0);
  /** Throttles automatic `startLoad(-1)` storms on live HLS (see `tryHlsLiveEdgeRestart`). */
  const hlsLiveEdgeRestartGateRef = useRef(0);
  /** Bumped on Try again — stale defer timers / old hls handlers must not re-show the overlay. */
  const livePlaybackRecoveryGenRef = useRef(0);
  /** Live Try again: first tap soft-reloads; second tap full pipeline reset. */
  const liveTryAgainStrikeRef = useRef(0);
  /** After recovery, suppress fatal overlays while MSE restabilizes (stops 2s re-error loop). */
  const livePlaybackErrorSuppressUntilRef = useRef(0);
  const cancelLiveMediaErrorDeferRef = useRef<() => void>(() => {});
  const deferredTeardownCancelRef = useRef<(() => void) | null>(null);
  /** Desktop Chromium live defaults to lowest safe rendition; set true when user picks Quality → Auto. */
  const userChoseAutoHlsQualityRef = useRef(false);
  /** After user opens Quality once, stop re-pinning lowest-safe on each manifest refresh. */
  const userTouchedHlsQualityRef = useRef(false);
  /** When true, skip automatic browser-friendly audio track selection. */
  const userPickedAudioTrackRef = useRef(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [duration, setDuration] = useState(0);
  const [time, setTime] = useState(0);
  const [vodChapterMarkers, setVodChapterMarkers] = useState<{
    key: string;
    markers: ParsedVodChapters;
  } | null>(null);
  const vodChapterMarkersRef = useRef<(markers: ParsedVodChapters) => void>(
    () => {}
  );
  /** Latest source-cache percent for the episode on screen. Null if the header never arrived. */
  const vodSourcePctRef = useRef<number | null>(null);
  const warmedNextUrlRef = useRef<string | null>(null);
  const warmStartedForRef = useRef<string | null>(null);
  useEffect(() => {
    playbackTimeRef.current = time;
  }, [time]);
  const [buffered, setBuffered] = useState(0);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(1);
  const [showControls, setShowControls] = useState(true);
  const showControlsRef = useRef(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  /** Latest `/api/stream` correlation id (frag/manifest XHR or VOD probe); shown on fatal playback errors for support. */
  const [streamSupportRequestId, setStreamSupportRequestId] = useState<
    string | null
  >(null);
  const streamSupportRequestIdRef = useRef<string | null>(null);
  const [needsTapToPlay, setNeedsTapToPlay] = useState(false);
  const [stalled, setStalled] = useState(false);
  /** Overrides episode URL for seek/retry; cleared on episode change. */
  const [vodPlaybackOverride, setVodPlaybackOverride] = useState<string | null>(
    null
  );
  /**
   * Copy-remux URL keyed by channel so a channel change drops it without
   * an effect setState.
   */
  const [remuxForChannel, setRemuxForChannel] = useState<{
    key: string;
    url: string;
  } | null>(null);
  const liveRemuxGaveUpRef = useRef(false);
  const liveBrowserGaveUpRef = useRef(false);
  const liveBrowserPendingRef = useRef(false);
  const liveMpegtsActiveRef = useRef(false);
  const liveMpegtsSettledRef = useRef(false);
  const [mpegtsSkipKey, setMpegtsSkipKey] = useState<string | null>(null);
  const liveChannelKey =
    current?.kind === "live" ? String(current.id) : "";
  const liveRemuxUrl =
    remuxForChannel?.key === liveChannelKey ? remuxForChannel.url : null;
  const skipLiveMpegts =
    mpegtsSkipKey != null && mpegtsSkipKey === liveChannelKey;
  const [vodTranscodeBoost, setVodTranscodeBoost] = useState(false);
  const [videoHasFrame, setVideoHasFrame] = useState(false);
  const [vodPrepStartedAt, setVodPrepStartedAt] = useState<number | null>(null);
  const [vodPrepProgress, setVodPrepProgress] = useState(8);
  const [vodSeekInFlight, setVodSeekInFlight] = useState(false);
  const [vodSeekTargetSec, setVodSeekTargetSec] = useState<number | null>(null);
  const [playbackRetryKey, setPlaybackRetryKey] = useState(0);
  const failLiveRemux = useCallback(() => {
    liveRemuxGaveUpRef.current = true;
    setRemuxForChannel(null);
    setLoading(true);
    setPlaybackRetryKey((k) => k + 1);
  }, [setLoading, setPlaybackRetryKey]);
  const vodTriedTranscodeRef = useRef(false);
  const vodPrepKickRef = useRef<AbortController | null>(null);
  const vodSeekPrepAbortRef = useRef<AbortController | null>(null);
  const [levels, setLevels] = useState<Level[]>([]);
  const [currentLevel, setCurrentLevel] = useState<number>(-1);
  const [subtitles, setSubtitles] = useState<SubtitleTrack[]>([]);
  const [activeSubtitle, setActiveSubtitle] = useState<number>(-1); // -1 = off
  const [audioTracks, setAudioTracks] = useState<PlayerAudioTrack[]>([]);
  const [activeAudioTrack, setActiveAudioTrack] = useState<number>(-1);
  const [playbackSpeed, setPlaybackSpeed] = useState(() =>
    typeof window === "undefined" ? 1 : readPreferredPlaybackSpeed()
  );
  const [showSettings, setShowSettings] = useState(false);
  const [showSubs, setShowSubs] = useState(false);
  const [showAudio, setShowAudio] = useState(false);
  const [showShare, setShowShare] = useState(false);
  const [showEpg, setShowEpg] = useState(false);
  const [copied, setCopied] = useState(false);
  const [copiedPageUrl, setCopiedPageUrl] = useState(false);
  const [dismissBraveFullscreenBanner, setDismissBraveFullscreenBanner] =
    useState(false);
  const [isFs, setIsFs] = useState(false);
  /** Mirrors `isFs` for synchronous fullscreen handlers (iOS requires zero async before webkitEnterFullscreen). */
  const isFsRef = useRef(false);
  /** Dedupe pointerdown (touch) + click so fullscreen isn’t toggled twice on iPhone. */
  const fullscreenTouchHandledRef = useRef(false);
  /** Native `touchend` (capture) calls fullscreen — survives WKWebView/React gesture quirks. */
  const fullscreenIosBtnRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    isFsRef.current = isFs;
  }, [isFs]);
  const [isPip, setIsPip] = useState(false);
  const [pipReady, setPipReady] = useState(false);
  /** Live: Safari sometimes decodes audio but paints no picture (poster glitch, audio-only variant, or codec/compositor edge case). */
  const [liveAudioNoPicture, setLiveAudioNoPicture] = useState(false);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** True while our sentinel `history.pushState` entry is active (hardware Back vs X close). */
  const playerHistoryActiveRef = useRef(false);
  const playerClosingRef = useRef(false);
  /** Hide timer must read latest playback/panel state — stale `isPlaying` in closures kept TV controls visible during series. */
  const isPlayingRef = useRef(isPlaying);
  const playerPanelsOpenRef = useRef(false);
  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);
  useEffect(() => {
    playerPanelsOpenRef.current =
      showSettings || showSubs || showAudio || showShare || showEpg;
  }, [showSettings, showSubs, showAudio, showShare, showEpg]);
  const stallTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const probeFetchRef = useRef<AbortController | null>(null);
  const fragLoadDowngradeRef = useRef(0);
  const flipOverlayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [flipPing, setFlipPing] = useState(0);

  const doFlip = useCallback(
    (delta: number, immediate = false) => {
      if (!canFlip) return;
      flip(delta, immediate ? { immediate: true } : undefined);
      setFlipPing((n) => n + 1);
      if (flipOverlayTimer.current) clearTimeout(flipOverlayTimer.current);
      flipOverlayTimer.current = setTimeout(() => setFlipPing(0), 1400);
    },
    [canFlip, flip]
  );
  const flipControlClass = livingRoomPlayback
    ? "grid size-12 place-items-center rounded-xl bg-white/15 hover:bg-white/25 active:bg-white/30 text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80"
    : "grid size-9 place-items-center rounded-lg bg-white/10 hover:bg-white/20 active:bg-white/25 text-white transition-colors";

  const isLive = current?.kind === "live";
  const isEmbedVod = Boolean(current?.embedPlayback) && !isLive;
  const catalogProviderPlayback =
    !isLive && (current?.catalogProviderServers?.length ?? 0) > 0;
  const providerPlaybackKey = current
    ? `${current.kind}:${current.catalogImdbId ?? current.id}:${current.catalogSeason ?? ""}:${current.catalogEpisode ?? ""}`
    : "closed";
  const embedFallbackEnabled = useSourcesAccessState().iptvFallbackEnabled;
  const creds = useAuth((s) => s.creds);
  const subscriptionGate = useSyncExternalStore(
    subscribeIptvSubscriptionGate,
    getIptvSubscriptionGateSnapshot,
    getIptvSubscriptionGateSnapshot
  );
  const subscriptionPlaybackBlocked = subscriptionGate.blocked;

  const handleSubscriptionRecheck = useCallback(() => {
    if (!creds) return;
    void beginManualSubscriptionRecheck(creds).then((active) => {
      if (active) {
        setError(null);
        setStalled(false);
        setPlaybackRetryKey((k) => k + 1);
        return;
      }
      queueMicrotask(() => {
        focusIptvExpiredSubscriptionCta();
      });
    });
  }, [creds]);

  const episodeVodUrl = useMemo(() => {
    if (!open || !current || current.kind === "live") return null;

    const preferServerTranscode =
      isVodTranscodeEnabledClient() &&
      vodNeedsServerTranscodePrep(current.containerExt, current.url) &&
      canVodTranscodeProxyUrl(current.url);

    if (!preferServerTranscode) return current.url;

    const accountKey = creds ? browseAccountKey(creds) : undefined;
    const resumeKey = vodResumeStorageKey(accountKey, current);
    const stored =
      resumeKey != null ? usePrefs.getState().getVodResume(resumeKey) : null;
    const resumeSec = playableStoredVodResumeSec(
      stored,
      current.durationSec ?? 0
    );

    return buildInitialVodPlaybackUrl(current.url, {
      containerExt: current.containerExt,
      compatMse: tvBrowser || silkLikeClient,
      resumeSec,
    });
  }, [open, current, creds, tvBrowser, silkLikeClient]);

  const vodPlaybackUrl = vodPlaybackOverrideApplies(
    vodPlaybackOverride,
    current?.url
  )
    ? vodPlaybackOverride
    : episodeVodUrl;

  const liveStreamId = isLive ? current?.id : undefined;
  /** Header “Now:” only while player is open — no background EPG when overlay is closed. */
  const epgShort = useShortEPG(liveStreamId, 24, open && !!liveStreamId);
  /** Full multi-day grid only when Schedule drawer is open (was freezing main thread + layout). */
  const epgFull = useFullEPG(liveStreamId, !!liveStreamId && showEpg);

  const epgHeaderListings = useMemo(() => {
    const fromShort =
      epgShort.status === "success"
        ? (epgShort.data?.epg_listings ?? [])
        : [];
    if (epgListingsHaveParsableTimes(fromShort)) return fromShort as PlayerEpgListing[];
    return [];
  }, [epgShort.status, epgShort.data]);

  const epgDrawerListings = useMemo(() => {
    const fromFull =
      epgFull.status === "success" ? (epgFull.data?.epg_listings ?? []) : [];
    const fromShort =
      epgShort.status === "success"
        ? (epgShort.data?.epg_listings ?? [])
        : [];
    if (
      epgListingsHaveParsableTimes(fromFull) &&
      fromFull.length > 0
    ) {
      return fromFull as PlayerEpgListing[];
    }
    if (epgListingsHaveParsableTimes(fromShort)) return fromShort as PlayerEpgListing[];
    return [];
  }, [epgFull.status, epgFull.data, epgShort.status, epgShort.data]);

  const epgDrawerRows = useMemo(
    () => buildSortedEpgRows(epgDrawerListings),
    [epgDrawerListings]
  );

  const epgScheduleLoading =
    showEpg &&
    epgDrawerRows.length === 0 &&
    (epgFull.isFetching || epgShort.isLoading);

  // Tick while a live channel is open (not only while the schedule drawer is
  // open) so the header "Now:" line knows the current time.
  const clockMs = useTickingClockMs(
    open && isLive ? 60_000 : null,
    open && isLive ? epgHeaderListings : null
  );

  /** Provider URL for copy/open-in-VLC (not used for Chromecast). */
  const directUrl = useMemo(() => {
    const fromProxy = extractStreamProxyUpstream(
      vodPlaybackUrl ?? current?.url
    );
    if (fromProxy) return fromProxy;
    if (!current || !creds) return null;
    const base = creds.server.replace(/\/+$/, "");
    const user = encodeURIComponent(creds.username);
    const pass = encodeURIComponent(creds.password);
    if (current.kind === "live") {
      return `${base}/live/${user}/${pass}/${current.id}.m3u8`;
    }
    const ext = current.containerExt || "mp4";
    const streamId = current.streamId ?? current.id;
    return `${base}/${current.kind}/${user}/${pass}/${streamId}.${ext}`;
  }, [current, creds, vodPlaybackUrl]);

  /**
   * Cast seek for VOD transcode only. Bucket to 60s so `timeupdate` does not
   * rebuild `castMedia` every tick (that used to retrigger cast pre-warm →
   * /api/cast/resolve storms and parallel provider connections on live TV).
   */
  const castSeekSec = useMemo(() => {
    if (isLive || !current) return undefined;
    const proxyUrl = vodPlaybackUrl ?? current.url;
    if (
      !(
        playbackUrlUsesVodTranscode(proxyUrl) ||
        vodNeedsServerTranscodePrep(current.containerExt, current.url)
      )
    ) {
      return undefined;
    }
    return Math.max(0, Math.floor(time / 60) * 60);
  }, [isLive, current, vodPlaybackUrl, time]);

  const castMedia = useMemo(() => {
    if (!current || typeof window === "undefined") return null;
    const proxyUrl = vodPlaybackUrl ?? current.url;
    return buildCastMediaDescriptor({
      origin: window.location.origin,
      current,
      isLive,
      proxyPlaybackUrl: proxyUrl,
      seekSec: castSeekSec,
    });
  }, [current, isLive, vodPlaybackUrl, castSeekSec]);

  /** Same-origin poster via /api/img — avoids CORS when panel logos are raw http(s) URLs. */
  const posterSrc = useMemo(
    () => (current?.poster ? buildImageProxy(current.poster) : undefined),
    [current]
  );

  const activePlaybackUrl = vodPlaybackUrl ?? current?.url ?? "";
  const usesTranscodePlayback = useMemo(
    () => playbackUrlUsesVodTranscode(activePlaybackUrl),
    [activePlaybackUrl]
  );
  /** Prep UI from first frame of open — not only after transcode URL is active (avoids long black screen on native probe). */
  const vodPrepEligible = useMemo(() => {
    if (!open || !current || isLive) return false;
    if (current.embedPlayback) return false;
    if (!isVodTranscodeEnabledClient()) return false;
    return (
      usesTranscodePlayback ||
      vodTranscodeBoost ||
      vodNeedsServerTranscodePrep(current.containerExt, current.url)
    );
  }, [
    open,
    current,
    isLive,
    usesTranscodePlayback,
    vodTranscodeBoost,
  ]);
  const showVodPrepare =
    vodPrepEligible && !videoHasFrame && !error && !vodSeekInFlight;
  const quickVodPlayerOpen = vodPrepEligible && !videoHasFrame;

  const episodeIdentity =
    open && current ? `${current.kind}:${current.id}:${current.url}` : null;

  useEffect(() => {
    if (!episodeIdentity) {
      episodeIdentityRef.current = null;
      return;
    }
    if (episodeIdentityRef.current === episodeIdentity) return;
    episodeIdentityRef.current = episodeIdentity;
    vodOutgoingPlayheadRef.current = true;
    vodResumeLockedRef.current = false;
    vodStartOffsetRef.current = 0;
    vodEncodedSecRef.current = 0;
    vodPlayheadHighWaterRef.current = 0;
    setMediaClockSec(0);

    // Seed resume hold synchronously before the playback pipeline effect runs.
    let resumeHold: VodTimelineHold | null = null;
    if (
      current &&
      current.kind !== "live" &&
      isVodTranscodeEnabledClient() &&
      vodNeedsServerTranscodePrep(current.containerExt, current.url) &&
      canVodTranscodeProxyUrl(current.url)
    ) {
      const accountKey = creds ? browseAccountKey(creds) : undefined;
      const resumeKey = vodResumeStorageKey(accountKey, current);
      const stored =
        resumeKey != null ? usePrefs.getState().getVodResume(resumeKey) : null;
      const playable = playableStoredVodResumeSec(
        stored,
        current.durationSec ?? 0
      );
      if (playable != null) {
        // The encode opens at the resume, so the playhead stays at 0.
        // The first minute still shares the from-start file and may seek.
        const opensAtSeek = quantizeTranscodeSeekSec(playable) > 0;
        resumeHold = {
          absoluteTimeSec: playable,
          startOffsetSec: opensAtSeek ? playable : 0,
        };
        vodPlayheadHighWaterRef.current = opensAtSeek ? 0 : playable;
      }
    }
    vodTimelineHoldRef.current = resumeHold;

    queueMicrotask(() => {
      setVideoHasFrame(false);
      setVodPrepProgress(8);
      setVodPrepStartedAt(Date.now());
      if (resumeHold) setVodSeekTargetSec(resumeHold.absoluteTimeSec);
    });
  }, [episodeIdentity, current, creds]);

  /** Slow server encode — nudge bar; hard fail only if decode never starts. */
  useEffect(() => {
    if (!showVodPrepare || !vodPrepStartedAt) return;
    let cancelled = false;
    const slowId = window.setTimeout(() => {
      setVodPrepProgress((p) => Math.max(p, 22));
    }, 12_000);
    // Mid-film resume into a finished encode needs longer than a cold start —
    // hls.js must parse a long VOD playlist then seek before the first frame.
    const encodedReady = vodEncodedSecRef.current > 60;
    const resumeTarget =
      vodSeekTargetSec != null && vodSeekTargetSec >= 15;
    const failMs = encodedReady || resumeTarget ? 90_000 : 28_000;
    const failId = window.setTimeout(() => {
      void (async () => {
        const stillFailing = () =>
          !cancelled &&
          startupFailureStillApplies(
            videoRef.current
              ? {
                  error: videoRef.current.error,
                  paused: videoRef.current.paused,
                  ended: videoRef.current.ended,
                  readyState: videoRef.current.readyState,
                  videoWidth: videoRef.current.videoWidth,
                  currentTime: videoRef.current.currentTime,
                  bufferedLength: videoRef.current.buffered.length,
                }
              : null
          );
        if (!stillFailing()) return;
        const manifestUrl = vodPlaybackUrl ?? current?.url ?? "";
        if (playbackUrlUsesVodTranscode(manifestUrl)) {
          try {
            const res = await fetch(manifestUrl, { credentials: "same-origin" });
            const raw = (await res.text()).trim();
            if (!stillFailing()) return;
            if (res.status === 503) {
              setError(
                humanizePlaybackErrorResponse(
                  raw,
                  "Server is busy preparing other videos. Wait a minute, then try again.",
                  503
                )
              );
              return;
            }
            if (res.status === 502 || res.status === 404) {
              setError(
                humanizePlaybackErrorResponse(
                  raw,
                  "Could not prepare this file for browser playback. Try again or use a native IPTV app.",
                  res.status
                )
              );
              return;
            }
          } catch {
            /* noop */
          }
        }
        if (!stillFailing()) return;
        setError(
          "This episode is taking unusually long to prepare. Check your connection, then try Play again — or use a native IPTV app for MKV files."
        );
      })();
    }, failMs);
    return () => {
      cancelled = true;
      window.clearTimeout(slowId);
      window.clearTimeout(failId);
    };
  }, [
    showVodPrepare,
    vodPrepStartedAt,
    current?.url,
    vodPlaybackUrl,
    vodSeekTargetSec,
  ]);

  /** After Try again: surface a clear error instead of an endless prep/spinner loop. */
  useEffect(() => {
    if (!showVodPrepare || playbackRetryKey === 0) return;
    const failMs = 55_000;
    const failId = window.setTimeout(() => {
      const v = videoRef.current;
      if (
        !startupFailureStillApplies(
          v
            ? {
                error: v.error,
                paused: v.paused,
                ended: v.ended,
                readyState: v.readyState,
                videoWidth: v.videoWidth,
                currentTime: v.currentTime,
                bufferedLength: v.buffered.length,
              }
            : null
        )
      ) {
        return;
      }
      setError(
        "Still couldn't start transcoded playback. Your provider may be slow or blocking the file — wait a minute, then try again, or use a native IPTV app for MKV files."
      );
    }, failMs);
    return () => window.clearTimeout(failId);
  }, [showVodPrepare, playbackRetryKey, current?.url, vodPlaybackUrl]);

  const applyVodDurationHint = useCallback((sec: number) => {
    if (!Number.isFinite(sec) || sec <= 1) return;
    const prev = vodDurationHintRef.current;
    if (prev > 300 && sec < prev * 0.5) return;
    vodDurationHintRef.current = sec;
    setVodTotalSec(sec);
    setDuration((d) => (d > sec * 0.95 ? d : sec));
  }, []);

  const applyVodTranscodeTimelineHints = useCallback(
    (hints: { startOffset?: number; encoded?: number }) => {
      if (hints.startOffset != null && hints.startOffset >= 0) {
        vodStartOffsetRef.current = hints.startOffset;
      }
      if (hints.encoded != null && hints.encoded > 0) {
        // Monotonic — never shrink on a reload/tip poll or false tc_seek forks.
        vodEncodedSecRef.current = Math.max(
          vodEncodedSecRef.current,
          hints.encoded
        );
      }
    },
    []
  );

  const transcodeSeekNeedsServerRestart = useCallback((absoluteSec: number) => {
    return transcodeSeekNeedsServerRestartPolicy({
      absoluteSec,
      startOffsetSec: vodStartOffsetRef.current,
      encodedSec: vodEncodedSecRef.current,
    });
  }, []);

  const restartTranscodeAtSeek = useCallback(
    (absoluteSec: number) => {
      if (!current || current.kind === "live") return;
      const active = vodPlaybackUrl ?? current.url;
      const url = buildVodTranscodeSeekUrl(active, current.url, absoluteSec, {
        compatMse: tvBrowser || silkLikeClient,
      });
      if (!url) return;

      const durationSec =
        vodDurationHintRef.current > 1
          ? vodDurationHintRef.current
          : vodTotalSec > 1
            ? vodTotalSec
            : undefined;
      // The reloaded encode starts at this time. The element stays at 0.
      // A jump inside the first minute still uses the from-start file.
      const at = Math.max(0, absoluteSec);
      vodTimelineHoldRef.current = {
        absoluteTimeSec: at,
        startOffsetSec: quantizeTranscodeSeekSec(at) > 0 ? at : 0,
        durationSec,
      };
      vodResumeLockedRef.current = true;

      vodTriedTranscodeRef.current = true;
      setVodTranscodeBoost(true);
      setVodSeekTargetSec(Math.max(0, absoluteSec));
      setVodSeekInFlight(true);
      setError(null);
      setTime(Math.max(0, absoluteSec));

      vodSeekPrepAbortRef.current?.abort();
      const prep = new AbortController();
      vodSeekPrepAbortRef.current = prep;
      if (vodSeekRestartTimerRef.current) {
        clearTimeout(vodSeekRestartTimerRef.current);
      }

      // Keep current playback up until the seek encode has a playlist.
      // Tearing down first + a 120s origin hold caused Cloudflare 524 freezes.
      const runSeekPrep = async () => {
        const result = await waitForVodTranscodePlaylistReady(url, {
          signal: prep.signal,
          deadlineMs: 180_000,
        });
        if (prep.signal.aborted || vodSeekPrepAbortRef.current !== prep) return;
        vodSeekPrepAbortRef.current = null;
        if (result !== "ready") {
          setVodSeekInFlight(false);
          setVodSeekTargetSec(null);
          vodTimelineHoldRef.current = null;
          const v = videoRef.current;
          if (v && Number.isFinite(v.currentTime)) {
            const off = vodStartOffsetRef.current;
            setTime(Math.max(0, off + v.currentTime));
          }
          return;
        }

        vodStartOffsetRef.current = 0;
        vodEncodedSecRef.current = 0;
        setVideoHasFrame(false);
        setLoading(true);

        const v = videoRef.current;
        if (v) {
          try {
            if (hlsRef.current) {
              hlsRef.current.stopLoad();
              hlsRef.current.destroy();
              hlsRef.current = null;
            }
            v.pause();
            detachVideoElement(v);
          } catch {
            /* noop */
          }
        }

        setVodPlaybackOverride(url);
      };
      // Held briefly so a burst of skips asks the server for one encode at the
      // final spot. Each request started its own encode, and they fought over
      // the server's few encode slots.
      vodSeekRestartTimerRef.current = setTimeout(() => {
        vodSeekRestartTimerRef.current = null;
        void runSeekPrep();
      }, VOD_SEEK_RESTART_SETTLE_MS);
    },
    [current, tvBrowser, silkLikeClient, vodPlaybackUrl, vodTotalSec]
  );

  useEffect(() => {
    if (!vodSeekInFlight) return;
    const target = vodSeekTargetSec;
    const el = videoRef.current;
    const off = usesTranscodePlayback ? vodStartOffsetRef.current : 0;
    const mediaSec =
      el && Number.isFinite(el.currentTime) ? off + el.currentTime : time;
    if (error) {
      if (target != null) {
        reportUxSeekOutcome({
          targetSec: target,
          landedSec: mediaSec,
          stillSeeking: true,
        });
      }
      queueMicrotask(() => {
        setVodSeekInFlight(false);
        setVodSeekTargetSec(null);
      });
      return;
    }
    const nearTarget =
      target != null &&
      Number.isFinite(time) &&
      Math.abs(time - target) < 3 &&
      time > 1;
    const mediaNear =
      target != null && Math.abs(mediaSec - target) <= 12 && mediaSec > 1;
    if (mediaNear) {
      reportUxSeekOutcome({
        targetSec: target,
        landedSec: mediaSec,
        stillSeeking: false,
      });
    }
    if (videoHasFrame || nearTarget) {
      queueMicrotask(() => {
        setVodSeekInFlight(false);
        setVodSeekTargetSec(null);
        setLoading(false);
      });
    }
  }, [vodSeekInFlight, videoHasFrame, error, time, vodSeekTargetSec, usesTranscodePlayback]);

  const retryPlayback = useCallback(() => {
    setError(null);
    setStreamSupportRequestId(null);
    setVideoHasFrame(false);
    setVodPrepProgress(8);
    setVodPrepStartedAt(Date.now());
    setStalled(false);
    setNeedsTapToPlay(false);

    vodPrepKickRef.current?.abort();
    vodPrepKickRef.current = null;
    vodSeekPrepAbortRef.current?.abort();
    vodSeekPrepAbortRef.current = null;

    const v = videoRef.current;
    if (v) {
      try {
        if (hlsRef.current) {
          hlsRef.current.stopLoad();
          hlsRef.current.destroy();
          hlsRef.current = null;
        }
        resetVideoElement(v);
      } catch {
        /* noop */
      }
    }

    if (current && current.kind !== "live" && isVodTranscodeEnabledClient()) {
      const active = vodPlaybackUrl ?? current.url;
      const retryUrl = buildVodTranscodeRetryUrl(active, current.url, {
        compatMse: tvBrowser || silkLikeClient,
      });
      if (retryUrl) {
        vodTriedTranscodeRef.current = true;
        setVodTranscodeBoost(true);
        // hls.js reloads this URL every few seconds. tc_reset on it restarts
        // the encode on each reload, so the picture freezes and the sound runs ahead.
        setVodPlaybackOverride(vodPlaybackUrlWithoutReset(retryUrl));
        setLoading(false);
        const kick = new AbortController();
        vodPrepKickRef.current = kick;
        void fetch(retryUrl, {
          credentials: "same-origin",
          cache: "no-store",
          signal: kick.signal,
        }).catch(() => {});
      } else if (
        vodNeedsServerTranscodePrep(current.containerExt, current.url) &&
        canVodTranscodeProxyUrl(current.url)
      ) {
        vodTriedTranscodeRef.current = true;
        setVodTranscodeBoost(true);
        const url = appendVodTranscodeHls(current.url, {
          compatMse: tvBrowser || silkLikeClient,
          resetCache: true,
        });
        setVodPlaybackOverride(vodPlaybackUrlWithoutReset(url));
        setLoading(false);
        const kick = new AbortController();
        vodPrepKickRef.current = kick;
        void fetch(url, {
          credentials: "same-origin",
          cache: "no-store",
          signal: kick.signal,
        }).catch(() => {});
      } else {
        setLoading(true);
      }
    } else {
      setLoading(true);
    }

    setPlaybackRetryKey((k) => k + 1);
  }, [current, tvBrowser, silkLikeClient, vodPlaybackUrl]);

  const requestVodTranscodeFallback = useCallback((): boolean => {
    if (!current || current.kind === "live") return false;
    if (vodTriedTranscodeRef.current) return false;
    if (!isVodTranscodeEnabledClient()) return false;
    if (!canVodTranscodeProxyUrl(current.url)) return false;
    vodTriedTranscodeRef.current = true;
    setVodTranscodeBoost(true);
    setVodPlaybackOverride(
      appendVodTranscodeHls(current.url, {
        compatMse: tvBrowser || silkLikeClient,
      })
    );
    setError(null);
    setStalled(false);
    setLoading(true);
    return true;
  }, [current, tvBrowser, silkLikeClient]);

  const requestVodTranscodeFallbackRef = useRef(requestVodTranscodeFallback);
  useEffect(() => {
    requestVodTranscodeFallbackRef.current = requestVodTranscodeFallback;
  }, [requestVodTranscodeFallback]);

  // Body scroll lock
  useEffect(() => {
    if (!open) return;
    const original = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = original;
    };
  }, [open]);

  useEffect(() => {
    vodSeekPrepAbortRef.current?.abort();
    vodSeekPrepAbortRef.current = null;
    queueMicrotask(() => setVodPlaybackOverride(null));
  }, [open, current?.kind, current?.id, current?.url]);

  useEffect(() => {
    if (!open || !current || current.kind === "live") {
      queueMicrotask(() => {
        vodTriedTranscodeRef.current = false;
        setVodTranscodeBoost(false);
        setVodSeekInFlight(false);
        setVodSeekTargetSec(null);
      });
      return;
    }

    const preferServerTranscode =
      isVodTranscodeEnabledClient() &&
      vodNeedsServerTranscodePrep(current.containerExt, current.url) &&
      canVodTranscodeProxyUrl(current.url);

    const accountKey = creds ? browseAccountKey(creds) : undefined;
    const resumeKey = vodResumeStorageKey(accountKey, current);
    const stored =
      resumeKey != null ? usePrefs.getState().getVodResume(resumeKey) : null;
    const resumeSec = playableStoredVodResumeSec(
      stored,
      current.durationSec ?? 0
    );

    queueMicrotask(() => {
      if (preferServerTranscode) {
        vodTriedTranscodeRef.current = true;
        setVodTranscodeBoost(true);
        warmVodTranscodePlay(current.url, {
          compatMse: tvBrowser || silkLikeClient,
        });
        if (resumeSec != null) {
          setVodSeekTargetSec(resumeSec);
        }
      } else {
        setVodTranscodeBoost(false);
        vodTriedTranscodeRef.current = false;
      }
    });
  }, [open, current, creds, tvBrowser, silkLikeClient]);

  // iOS / older WebKit: redundant playsinline attrs avoid fullscreen-only decode paths.
  // x-webkit-airplay allows routing the playing element to Apple TV.
  useEffect(() => {
    if (!open || !current) return;
    const v = videoRef.current;
    if (!v) return;
    v.setAttribute("playsinline", "true");
    v.setAttribute("webkit-playsinline", "true");
    v.setAttribute("x-webkit-airplay", "allow");
  }, [open, current]);

  const vodCueKey =
    current && current.kind !== "live"
      ? `${current.kind}:${current.id}:${current.streamId ?? ""}:${current.url}`
      : "";
  const vodCueKeyRef = useRef(vodCueKey);
  useEffect(() => {
    vodCueKeyRef.current = vodCueKey;
    vodChapterMarkersRef.current = (markers) => {
      const key = vodCueKeyRef.current;
      if (!key) return;
      setVodChapterMarkers((prev) =>
        prev && prev.key === key && sameChapterMarkers(prev.markers, markers)
          ? prev
          : { key, markers }
      );
    };
  }, [vodCueKey]);
  const chapterMarkers =
    vodChapterMarkers && vodChapterMarkers.key === vodCueKey
      ? vodChapterMarkers.markers
      : null;

  const failLiveBrowserTranscode = useCallback(() => {
    liveBrowserGaveUpRef.current = true;
    liveBrowserPendingRef.current = false;
    setLoading(false);
    setStalled(false);
    setError(liveBrowserTranscodeFailedMessage());
  }, []);

  const requestLiveBrowserTranscode = useCallback(() => {
    if (liveBrowserGaveUpRef.current) return false;
    const elementSrc =
      videoRef.current?.currentSrc || videoRef.current?.src || "";
    if (playbackUrlUsesLiveBrowserTranscode(elementSrc)) return false;
    if (liveBrowserPendingRef.current) return true;
    if (!current || current.kind !== "live") return false;
    const already = playbackUrlUsesLiveBrowserTranscode(liveRemuxUrl ?? "");
    const narrow =
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 768px)").matches;
    const phone = isPhoneLiveClient({
      appleMobile: isAppleMobileWebKitDevice(),
      userAgent:
        typeof navigator !== "undefined" ? navigator.userAgent || "" : "",
      narrowViewport: narrow,
      tv: tvBrowser,
      silk: silkLikeClient,
    });
    if (
      !shouldOfferLiveBrowserTranscode({
        isLive: true,
        alreadyOnBrowserTranscode: already,
        gaveUp: false,
        appleMobile: isAppleMobileWebKitDevice(),
        safariFamily: isSafariFamilyWithoutChromium(),
        mobilePhone: phone || (narrow && !tvBrowser && !silkLikeClient),
      })
    ) {
      return false;
    }
    const next = withLiveBrowserTranscode(current.url);
    if (!next) return false;
    liveBrowserPendingRef.current = true;
    setRemuxForChannel({ key: String(current.id), url: next });
    setError(null);
    setStalled(false);
    setLoading(true);
    setPlaybackRetryKey((k) => k + 1);
    return true;
  }, [current, liveRemuxUrl, silkLikeClient, tvBrowser]);

  const requestLiveBrowserTranscodeRef = useRef(requestLiveBrowserTranscode);
  useEffect(() => {
    requestLiveBrowserTranscodeRef.current = requestLiveBrowserTranscode;
  }, [requestLiveBrowserTranscode]);

  const settleLiveMpegts = useCallback(
    (action: "hls" | "transcode") => {
      if (liveMpegtsSettledRef.current) return;
      liveMpegtsSettledRef.current = true;
      liveMpegtsActiveRef.current = false;
      if (action === "transcode" && requestLiveBrowserTranscode()) return;
      if (!liveChannelKey) return;
      setMpegtsSkipKey(liveChannelKey);
      setError(null);
      setStalled(false);
      setLoading(true);
      setPlaybackRetryKey((k) => k + 1);
    },
    [liveChannelKey, requestLiveBrowserTranscode]
  );
  const settleLiveMpegtsRef = useRef(settleLiveMpegts);
  useEffect(() => {
    settleLiveMpegtsRef.current = settleLiveMpegts;
  }, [settleLiveMpegts]);

  usePlayerPlaybackPipeline({
    open,
    current,
    isLive,
    creds,
    subscriptionPlaybackBlocked,
    vodPlaybackUrl,
    liveRemuxUrl,
    onLiveRemuxFailed: failLiveRemux,
    requestLiveBrowserTranscodeRef,
    onLiveBrowserTranscodeFailed: failLiveBrowserTranscode,
    skipLiveMpegts,
    liveMpegtsActiveRef,
    settleLiveMpegtsRef,
    playbackRetryKey,
    chromiumDesktopClient,
    tvBrowser,
    silkLikeClient,
    hlsRuntime,
    videoRef,
    hlsRef,
    streamSupportRequestIdRef,
    liveTryAgainStrikeRef,
    fragLoadDowngradeRef,
    probeFetchRef,
    vodDurationHintRef,
    vodStartOffsetRef,
    vodEncodedSecRef,
    hlsLiveEdgeRestartGateRef,
    livePlaybackRecoveryGenRef,
    livePlaybackErrorSuppressUntilRef,
    userChoseAutoHlsQualityRef,
    userTouchedHlsQualityRef,
    userPickedAudioTrackRef,
    vodPrepKickRef,
    vodSeekRestartTimerRef,
    stallTimer,
    deferredTeardownCancelRef,
    requestVodTranscodeFallbackRef,
    setError,
    setStreamSupportRequestId,
    setNeedsTapToPlay,
    setStalled,
    setTime,
    setDuration,
    setVodTotalSec,
    setLevels,
    setCurrentLevel,
    setSubtitles,
    setActiveSubtitle,
    setAudioTracks,
    setActiveAudioTrack,
    setLiveAudioNoPicture,
    setLoading,
    setVolume,
    setVideoHasFrame,
    setVodPrepProgress,
    applyVodDurationHint,
    applyVodTranscodeTimelineHints,
    onVodChapterMarkersRef: vodChapterMarkersRef,
    vodSourcePctRef,
    vodTimelineHoldRef,
    vodResumeLockedRef,
    vodScrubbingRef,
    vodPlayheadHighWaterRef,
    vodOutgoingPlayheadRef,
    vodSeekSuppressTipPersistUntilRef,
    providerPlaybackDispatchRef,
  });

  usePlayerVodResume({
    open,
    current,
    isLive,
    creds,
    vodPlaybackUrl,
    videoRef,
    hlsRef,
    vodDurationHintRef,
    vodStartOffsetRef,
    vodEncodedSecRef,
    vodResumeLockedRef,
    vodScrubbingRef,
    vodSeekSuppressTipPersistUntilRef,
    restartTranscodeAtSeek,
  });

  usePlayerLiveSupplements({
    open,
    current,
    chromiumDesktopClient,
    silkLikeClient,
    mobileLikeViewport,
    tvBrowser,
    videoRef,
    hlsRef,
    playlist,
    index,
  });

  const wakeReinitPlayback = useCallback(() => {
    livePlaybackRecoveryGenRef.current += 1;
    liveTryAgainStrikeRef.current = 0;
    setError(null);
    setStalled(false);
    setLoading(true);

    /**
     * Long background → full reinit used to `setTime(0)` and reload without
     * `tc_seek` / timeline hold, so pause → break → play restarted at 00:00.
     */
    if (current && current.kind !== "live") {
      const v = videoRef.current;
      const off = usesTranscodePlayback ? vodStartOffsetRef.current : 0;
      let absolute = playbackTimeRef.current;
      if (v && Number.isFinite(v.currentTime)) {
        absolute = Math.max(absolute, off + v.currentTime);
      }
      const resumeKey = creds
        ? vodResumeStorageKey(browseAccountKey(creds), current)
        : null;
      if (resumeKey) {
        const saved = usePrefs.getState().getVodResume(resumeKey);
        const durGuess =
          vodDurationHintRef.current > 1
            ? vodDurationHintRef.current
            : current.durationSec ?? 0;
        const playable = playableStoredVodResumeSec(saved, durGuess);
        if (playable != null) {
          absolute = Math.max(absolute, playable);
        }
      }
      absolute = Math.max(0, absolute);
      const durationSec =
        vodDurationHintRef.current > 1
          ? vodDurationHintRef.current
          : vodTotalSec > 1
            ? vodTotalSec
            : undefined;
      if (resumeKey && durationSec) {
        applyVodResumePersist(
          resumeKey,
          decidePassiveVodResumePersist(absolute, durationSec)
        );
      }

      if (absolute >= 15) {
        const onTranscode =
          usesTranscodePlayback ||
          playbackUrlUsesVodTranscode(vodPlaybackUrl ?? current.url);
        if (onTranscode) {
          // Only fork a seek job when jumping past encoded coverage. Wake into
          // an already-covered from-0 encode must not zero encodedSec / tc_seek.
          if (
            transcodeSeekNeedsServerRestartPolicy({
              absoluteSec: absolute,
              startOffsetSec: vodStartOffsetRef.current,
              encodedSec: vodEncodedSecRef.current,
            })
          ) {
            restartTranscodeAtSeek(absolute);
            return;
          }
          vodTimelineHoldRef.current = {
            absoluteTimeSec: absolute,
            startOffsetSec: vodStartOffsetRef.current,
            durationSec,
          };
          vodResumeLockedRef.current = true;
          const active = vodPlaybackUrl ?? current.url;
          const clean = buildVodTranscodeSeekUrl(active, current.url, 0, {
            compatMse: tvBrowser || silkLikeClient,
          });
          if (clean && clean !== active) {
            setVodPlaybackOverride(clean);
          }
        } else {
          vodTimelineHoldRef.current = {
            absoluteTimeSec: absolute,
            startOffsetSec: 0,
            durationSec,
          };
        }
      }
    }

    setPlaybackRetryKey((k) => k + 1);
  }, [
    current,
    creds,
    usesTranscodePlayback,
    vodPlaybackUrl,
    vodTotalSec,
    restartTranscodeAtSeek,
    tvBrowser,
    silkLikeClient,
  ]);

  usePlayerPageLifecycle({
    open,
    current,
    videoRef,
    hlsRef,
    hlsLiveEdgeRestartGateRef,
    onWakeFullReinit: wakeReinitPlayback,
  });

  usePlayerVideoEvents({
    open,
    current,
    videoRef,
    hlsRef,
    hlsLiveEdgeRestartGateRef,
    usesTranscodePlayback,
    vodTotalSec,
    vodDurationHintRef,
    vodStartOffsetRef,
    vodEncodedSecRef,
    vodScrubbingRef,
    vodPlayheadHighWaterRef,
    vodOutgoingPlayheadRef,
    mobileLikeViewport,
    chromiumDesktopClient,
    cancelLiveMediaErrorDeferRef,
    livePlaybackErrorSuppressUntilRef,
    requestVodTranscodeFallbackRef,
    requestLiveBrowserTranscodeRef,
    liveBrowserPendingRef,
    liveMpegtsActiveRef,
    settleLiveMpegtsRef,
    setIsPlaying,
    setNeedsTapToPlay,
    setLoading,
    setStalled,
    setTime,
    setBuffered,
    setMuted,
    setVolume,
    setError,
    setLiveAudioNoPicture,
    setVideoHasFrame,
    setVodPrepProgress,
    setIsPip,
    setMediaClockSec,
    applyVodDurationHint,
  });

  useEffect(() => {
    liveRemuxGaveUpRef.current = false;
    liveBrowserGaveUpRef.current = false;
    liveBrowserPendingRef.current = false;
    liveMpegtsSettledRef.current = false;
  }, [liveChannelKey]);

  useEffect(() => {
    if (!open || current?.kind !== "live") return;
    beginLivePlaybackSession();
    return () => endLivePlaybackSession();
  }, [open, current?.kind, current?.id]);

  const requestLiveRemux = useCallback(() => {
    if (liveRemuxGaveUpRef.current) return;
    if (!current || current.kind !== "live") return;
    const next = withLiveCopyRemux(withLiveHlsCompatMse(current.url, true));
    if (!next) return;
    const key = String(current.id);
    setRemuxForChannel((prev) =>
      prev?.key === key && prev.url === next ? prev : { key, url: next }
    );
    setLoading(true);
    setPlaybackRetryKey((k) => k + 1);
  }, [current, setLoading, setPlaybackRetryKey]);

  const silkVodStartupWatch =
    silkLikeClient &&
    !isLive &&
    playbackUrlUsesVodTranscode(vodPlaybackUrl ?? current?.url ?? "");

  const recoverSilkVodStartup = useCallback(() => {
    const el = videoRef.current;
    const hls = hlsRef.current;
    if (!el || !hls) return;
    setError(null);
    setStalled(false);
    recoverTvLiveMedia(hls, el);
    try {
      hls.startLoad(0);
    } catch {
      /* noop */
    }
  }, [videoRef, hlsRef, setError, setStalled]);

  useTvLiveFreezeWatchdog({
    open,
    isLive,
    startupWatch: silkVodStartupWatch,
    channelId: liveChannelKey || null,
    videoRef,
    hlsRef,
    remuxActive: liveRemuxUrl != null,
    remuxGaveUpRef: liveRemuxGaveUpRef,
    onReinit: isLive ? wakeReinitPlayback : recoverSilkVodStartup,
    onRemuxBudget: requestLiveRemux,
  });

  usePlayerSidecarSubtitles({ open, current, creds, videoRef });

  // Native / sidecar / CEA-708 tracks on <video> (keep HLS menu entries).
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const syncNative = () => {
      const native: SubtitleTrack[] = Array.from(v.textTracks).flatMap(
        (t, i) => {
          if (t.kind !== "subtitles" && t.kind !== "captions") return [];
          return [
            {
              id: NATIVE_SUBTITLE_ID_BASE + i,
              label:
                t.label ||
                t.language ||
                (t.kind === "captions" ? "Captions" : `Subtitle ${i + 1}`),
              lang: t.language || undefined,
              source: "native" as const,
            },
          ];
        }
      );
      setSubtitles((prev) => {
        const hls = prev.filter((s) => s.source === "hls");
        const extra = native.filter(
          (n) =>
            !hls.some(
              (h) =>
                (h.label && h.label === n.label) ||
                (h.lang && n.lang && h.lang === n.lang)
            )
        );
        return [...hls, ...extra];
      });
    };
    v.textTracks?.addEventListener?.("addtrack", syncNative);
    syncNative();
    return () => {
      v.textTracks?.removeEventListener?.("addtrack", syncNative);
    };
  }, [open, current]);

  const getPlaybackDuration = useCallback(() => {
    const v = videoRef.current;
    const vd = v?.duration;
    return resolveEffectiveVodDuration({
      isLive,
      titleDurationSec: vodTotalSec > 1 ? vodTotalSec : vodDurationHintRef.current,
      mediaDurationSec: duration,
      mediaClockSec: Number.isFinite(vd) ? vd : mediaClockSec,
    });
  }, [isLive, vodTotalSec, duration, mediaClockSec]);

  const getPlaybackTimeNow = useCallback(() => {
    const v = videoRef.current;
    if (v && Number.isFinite(v.currentTime)) {
      const off = usesTranscodePlayback ? vodStartOffsetRef.current : 0;
      return Math.max(0, off + v.currentTime);
    }
    return playbackTimeRef.current;
  }, [usesTranscodePlayback]);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    const intent = v.paused ? "play" : "pause";
    const startSec = getPlaybackTimeNow();
    const kind = current?.kind;
    if (intent === "play") voidSafeVideoPlay(v, () => setNeedsTapToPlay(true));
    else v.pause();
    if (kind !== "live" && kind !== "movie" && kind !== "series") return;
    window.setTimeout(() => {
      const el = videoRef.current;
      if (!el) return;
      const detail = el.error?.message ?? null;
      reportUxPlayPause({
        intent,
        followed: intent === "play" ? !el.paused : el.paused,
        playheadDeltaSec: Math.abs(getPlaybackTimeNow() - startSec),
        readyState: el.readyState,
        hasError: Boolean(el.error),
        seeking: el.seeking || vodScrubbingRef.current,
        buffer: bufferBucketForVideo(el),
        kind,
        detail,
      });
    }, 800);
  }, [current?.kind, getPlaybackTimeNow]);

  const seekVideoTo = useCallback(
    (absoluteSeconds: number) => {
      const v = videoRef.current;
      if (!v || isLive) return;
      const dur = getPlaybackDuration();
      // Early return must stay inert — locking resume here permanently skipped
      // the one-shot resume apply when duration headers had not arrived yet.
      if (!dur || !Number.isFinite(dur)) return;

      const absolute = Math.max(0, Math.min(dur - 0.25, absoluteSeconds));
      if (current?.kind === "movie" || current?.kind === "series") {
        reportUxSeekStart({
          kind: current.kind,
          fromSec: getPlaybackTimeNow(),
          targetSec: absolute,
          transcode: usesTranscodePlayback,
        });
      }
      vodResumeLockedRef.current = true;
      vodScrubbingRef.current = true;
      vodSeekSuppressTipPersistUntilRef.current =
        Date.now() + VOD_SEEK_SUPPRESS_TIP_PERSIST_MS;
      const landGen = ++vodSeekLandGenRef.current;

      const resumeKey =
        creds && current
          ? vodResumeStorageKey(browseAccountKey(creds), current)
          : null;
      const persistIfLanded = () => {
        if (landGen !== vodSeekLandGenRef.current) return;
        if (!resumeKey) return;
        applyVodResumePersist(
          resumeKey,
          decideVodResumePersist(absolute, dur)
        );
      };
      const clearScrubGate = () => {
        if (landGen !== vodSeekLandGenRef.current) return;
        vodScrubbingRef.current = false;
      };

      // Backward scrubs into media already in this playlist stay here.
      // Restarting the server encode kept the old picture playing, and the
      // playing-only snap recovery pulled the playhead back to the tip.
      const nowAbs = getPlaybackTimeNow();
      const backwardScrub =
        usesTranscodePlayback &&
        Number.isFinite(nowAbs) &&
        absolute + 0.75 < nowAbs;

      if (
        usesTranscodePlayback &&
        transcodeSeekNeedsServerRestart(absolute)
      ) {
        if (vodSeekRestartTimerRef.current) {
          clearTimeout(vodSeekRestartTimerRef.current);
          vodSeekRestartTimerRef.current = null;
        }
        setTime(absolute);
        restartTranscodeAtSeek(absolute);
        // Server restart rebuilds the pipeline at the target — safe to bookmark.
        persistIfLanded();
        clearScrubGate();
        return;
      }

      if (vodSeekRestartTimerRef.current || vodSeekPrepAbortRef.current) {
        // A skip past the tip followed by one back into the playlist. The
        // held server seek would otherwise reload the player at the old spot.
        if (vodSeekRestartTimerRef.current) {
          clearTimeout(vodSeekRestartTimerRef.current);
          vodSeekRestartTimerRef.current = null;
        }
        vodSeekPrepAbortRef.current?.abort();
        vodSeekPrepAbortRef.current = null;
        vodTimelineHoldRef.current = null;
        setVodSeekInFlight(false);
        setVodSeekTargetSec(null);
      }

      const off = vodStartOffsetRef.current;
      const relative = usesTranscodePlayback
        ? Math.max(0, absolute - off)
        : absolute;
      if (usesTranscodePlayback) {
        // Drop the tip watermark before the element moves. Otherwise the
        // playing-only snap recovery treats the rewind as a glitch.
        vodPlayheadHighWaterRef.current = relative;
      }
      const hls = hlsRef.current;
      setTime(absolute);

      const finishLanded = () => {
        if (landGen !== vodSeekLandGenRef.current) return;
        setTime(absolute);
        const landedSec = getPlaybackTimeNow();
        reportUxSeekOutcome({
          targetSec: absolute,
          landedSec: landedSec,
          stillSeeking: Math.abs(landedSec - absolute) > 12,
        });
        persistIfLanded();
        clearScrubGate();
      };

      // Large backward scrubs on growing/finished transcode HLS need a clean
      // reload at the target — startLoad alone often leaves the playhead stuck.
      if (hls && usesTranscodePlayback) {
        const seekLanded = (el: HTMLVideoElement) =>
          vodSeekPlayheadLanded(el.currentTime, relative) &&
          vodSeekTargetBuffered(el.buffered, relative);

        const applySeek = () => {
          const h = hlsRef.current;
          const el = videoRef.current;
          if (!h || !el || landGen !== vodSeekLandGenRef.current) return;
          // hls.js drops a backward currentTime while the element is playing.
          // Pause first, then ask for the segment at the target. The clock
          // alone is not a seek: the element accepts 15:00 before any media
          // is there, and playback stays on the opening.
          if (backwardScrub) {
            try {
              el.pause();
            } catch {
              /* noop */
            }
          }
          try {
            h.startLoad(relative);
          } catch {
            /* noop */
          }
          try {
            el.currentTime = relative;
          } catch {
            /* noop */
          }
        };
        applySeek();

        const onSeeked = () => {
          const el = videoRef.current;
          if (!el || landGen !== vodSeekLandGenRef.current) return;
          if (seekLanded(el)) {
            el.removeEventListener("seeked", onSeeked);
            finishLanded();
          }
        };
        v.addEventListener("seeked", onSeeked);

        let tries = 0;
        let didReload = false;
        const verifyLanded = () => {
          if (landGen !== vodSeekLandGenRef.current) {
            v.removeEventListener("seeked", onSeeked);
            return;
          }
          const el = videoRef.current;
          if (!el) {
            v.removeEventListener("seeked", onSeeked);
            return;
          }
          if (seekLanded(el)) {
            v.removeEventListener("seeked", onSeeked);
            finishLanded();
            return;
          }
          tries += 1;
          // One retry if the first load never buffered. More than that aborts
          // the segment the player is already fetching.
          if (!didReload && vodSeekShouldReloadPipeline(tries)) {
            didReload = true;
            applySeek();
          }
          if (tries < VOD_SEEK_LAND_MAX_TRIES) {
            window.setTimeout(verifyLanded, VOD_SEEK_LAND_RETRY_MS);
            return;
          }
          // Give up quietly — keep tip-persist suppressed; do not bookmark tip.
          v.removeEventListener("seeked", onSeeked);
          const stuck = videoRef.current;
          if (
            stuck &&
            !vodSeekPlayheadLanded(stuck.currentTime, relative) &&
            usesTranscodePlayback
          ) {
            vodPlayheadHighWaterRef.current = stuck.currentTime;
          }
          reportUxSeekOutcome({
            targetSec: absolute,
            landedSec: getPlaybackTimeNow(),
            stillSeeking: true,
          });
          clearScrubGate();
        };
        window.setTimeout(verifyLanded, VOD_SEEK_LAND_RETRY_MS);
        voidSafeVideoPlay(v);
        return;
      }

      try {
        if (backwardScrub) v.pause();
        v.currentTime = relative;
      } catch {
        /* noop */
      }
      requestAnimationFrame(() => {
        if (landGen !== vodSeekLandGenRef.current) return;
        try {
          if (!vodSeekPlayheadLanded(v.currentTime, relative, 0.5)) {
            v.currentTime = relative;
          }
        } catch {
          /* noop */
        }
        finishLanded();
      });
      voidSafeVideoPlay(v);
    },
    [
      isLive,
      getPlaybackDuration,
      getPlaybackTimeNow,
      usesTranscodePlayback,
      transcodeSeekNeedsServerRestart,
      restartTranscodeAtSeek,
      creds,
      current,
    ]
  );

  const seek = useCallback(
    (delta: number) => {
      if (isLive) return;
      seekVideoTo(getPlaybackTimeNow() + delta);
    },
    [isLive, seekVideoTo, getPlaybackTimeNow]
  );

  const setMute = useCallback((m: boolean) => {
    const v = videoRef.current;
    if (!v) return;
    applyElementMuted(v, m);
    setMuted(m);
    if (!m && v.volume === 0 && !isAppleMobileWebKitDevice()) {
      v.volume = 1;
      setVolume(1);
    }
    // iOS applies unmute to an already-playing HLS element only if play()
    // runs again inside the same tap.
    if (!m && isAppleMobileWebKitDevice() && !v.paused) {
      void v.play().catch(() => {});
    }
  }, []);

  const setVol = useCallback((val: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.volume = val;
    if (val > 0 && v.muted) v.muted = false;
  }, []);

  const onScrubStart = useCallback(() => {
    vodScrubbingRef.current = true;
  }, []);

  const onScrubPreview = useCallback(
    (targetSec: number) => {
      if (isLive) return;
      setTime(targetSec);
    },
    [isLive]
  );

  const vodCues = usePlayerVodCues({
    open,
    current,
    timeSec: time,
    titleDurationSec: vodTotalSec,
    seeking: vodSeekInFlight,
    chapterMarkers,
  });

  const onSeekCommit = useCallback(
    (targetSec: number) => {
      if (isLive) return;
      if (!Number.isFinite(targetSec) || targetSec < 0) return;
      vodCues.rememberManualSeek(getPlaybackTimeNow(), targetSec);
      // Keep scrubbing gate through async land — clearing here lets timeupdate
      // snap the UI back to the tip before MSE finishes seeking.
      vodScrubbingRef.current = true;
      seekVideoTo(targetSec);
    },
    [isLive, seekVideoTo, getPlaybackTimeNow, vodCues.rememberManualSeek]
  );

  const onScrubCancel = useCallback(() => {
    // Only abort when no land was started. SeekBar ignores cancel after commit;
    // gesture-cancel still reaches here before seekVideoTo bumps landGen.
    vodSeekLandGenRef.current += 1;
    vodScrubbingRef.current = false;
    const v = videoRef.current;
    if (!v || !Number.isFinite(v.currentTime)) return;
    const off = usesTranscodePlayback ? vodStartOffsetRef.current : 0;
    setTime(Math.max(0, off + v.currentTime));
  }, [usesTranscodePlayback]);

  /**
   * Chrome / Brave / Edge / Arc (Chromium) on macOS & Windows: ties the player to the OS media overlay,
   * taskbar mini-player, Bluetooth headset buttons, and keyboard media keys where supported.
   */
  useEffect(() => {
    if (typeof navigator === "undefined" || !("mediaSession" in navigator)) return;
    const ms = navigator.mediaSession;

    const clearHandlers = () => {
      const actions: MediaSessionAction[] = [
        "play",
        "pause",
        "stop",
        "seekbackward",
        "seekforward",
        "previoustrack",
        "nexttrack",
      ];
      for (const a of actions) {
        try {
          ms.setActionHandler(a, null);
        } catch {
          /* action not supported */
        }
      }
    };

    if (!open || !current) {
      clearHandlers();
      ms.metadata = null;
      ms.playbackState = "none";
      return;
    }

    const artwork: MediaImage[] = [];
    const href = buildImageProxyAbsolute(current.poster);
    if (href) {
      artwork.push({ src: href, sizes: "512x512", type: "image/jpeg" });
    }

    try {
      ms.metadata = new MediaMetadata({
        title: current.title,
        artist:
          current.subtitle ||
          (current.kind === "live"
            ? "Live TV"
            : current.kind === "series"
              ? "Series"
              : "Movie"),
        album:
          current.kind === "live"
            ? "Live"
            : current.kind === "series"
              ? "Episodes"
              : "Movies",
        ...(artwork.length ? { artwork } : {}),
      });
    } catch {
      /* MediaMetadata throws on some invalid artwork strings */
    }

    ms.playbackState = isPlaying ? "playing" : "paused";

    try {
      ms.setActionHandler("play", () => {
        togglePlay();
      });
      ms.setActionHandler("pause", () => {
        togglePlay();
      });
      ms.setActionHandler("stop", () => {
        close();
      });
    } catch {
      /* noop */
    }

    const seekStep = tvBrowser ? 15 : 10;
    if (!isLive) {
      try {
        ms.setActionHandler("seekbackward", () => seek(-seekStep));
        ms.setActionHandler("seekforward", () => seek(seekStep));
      } catch {
        /* noop */
      }
    }

    if (flipWithArrowKeys) {
      try {
        ms.setActionHandler("previoustrack", () => doFlip(-1));
        ms.setActionHandler("nexttrack", () => doFlip(1));
      } catch {
        /* noop */
      }
    }

    return () => {
      clearHandlers();
      ms.metadata = null;
      ms.playbackState = "none";
    };
  }, [
    open,
    current,
    isPlaying,
    isLive,
    flipWithArrowKeys,
    togglePlay,
    seek,
    close,
    doFlip,
    tvBrowser,
  ]);

  /**
   * Must stay synchronous for iOS: `webkitEnterFullscreen` only works inside an
   * uninterrupted user gesture — async/await before it breaks Brave/Safari.
   * Touch: handle pointerdown so the gesture isn’t “lost” before click on WKWebView.
   */
  const fullscreenGestureToggle = useCallback(() => {
    const el = containerRef.current;
    if (!el) return;

    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
      return;
    }

    const embedFrame = el.querySelector("[data-embed-stage] iframe");
    if (embedFrame) {
      requestDomFullscreen(embedFrame);
      return;
    }

    const v = videoRef.current as VideoWebKit | null;
    if (!v) return;

    if (isFsRef.current) {
      if (typeof v.webkitExitFullscreen === "function") {
        try {
          v.webkitExitFullscreen();
        } catch {
          /* noop */
        }
        return;
      }
      if (typeof v.webkitSetPresentationMode === "function") {
        try {
          v.webkitSetPresentationMode("inline");
        } catch {
          /* noop */
        }
        return;
      }
    }

    if (isAppleMobileWebKitDevice()) {
      const supportsFs = v.webkitSupportsFullscreen !== false;
      if (
        supportsFs &&
        typeof v.webkitEnterFullscreen === "function"
      ) {
        try {
          v.webkitEnterFullscreen();
          return;
        } catch {
          /* fall through */
        }
      }
      if (typeof v.webkitSetPresentationMode === "function") {
        try {
          v.webkitSetPresentationMode("fullscreen");
          return;
        } catch {
          /* fall through */
        }
      }
    }

    // Always use the container div for DOM fullscreen — including TV/Silk
    // browsers. Using the <video> element puts the TV browser into its
    // native video-player UI which intercepts the hardware Back button
    // before our JavaScript ever sees it, making the page feel frozen.
    requestDomFullscreen(el);
    void Promise.resolve().then(() => {
      if (document.fullscreenElement || isFsRef.current) return;
      // Container fullscreen failed — try the video element as last resort.
      requestDomFullscreen(v);
      void Promise.resolve().then(() => {
        if (document.fullscreenElement || isFsRef.current) return;
        try {
          v.webkitEnterFullscreen?.();
        } catch {
          /* noop */
        }
      });
      });
  }, []);

  /**
   * WKWebView (Brave iOS): bind fullscreen on real `touchend` so the gesture chain stays intact.
   * Controls mount/unmount with `showControls` — deps must include it or the ref stays null.
   */
  useEffect(() => {
    if (!open || !showControls) return;
    const btn = fullscreenIosBtnRef.current;
    if (!btn || !isAppleMobileWebKitDevice()) return;
    const onTouchEnd = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      fullscreenTouchHandledRef.current = true;
      fullscreenGestureToggle();
      window.setTimeout(() => {
        fullscreenTouchHandledRef.current = false;
      }, 400);
    };
    btn.addEventListener("touchend", onTouchEnd, { capture: true, passive: false });
    return () =>
      btn.removeEventListener("touchend", onTouchEnd, {
        capture: true,
      } as AddEventListenerOptions);
  }, [open, showControls, fullscreenGestureToggle]);

  const togglePip = useCallback(() => {
    void toggleVideoPictureInPicture(videoRef.current);
  }, []);

  useEffect(() => {
    if (!open) {
      queueMicrotask(() => setPipReady(false));
      return;
    }
    const v = videoRef.current;
    if (!v) return;

    const sync = () => {
      setPipReady(isPictureInPictureSupported(v) && v.readyState >= 1);
    };
    sync();
    const onEmptied = () => setPipReady(false);
    v.addEventListener("loadedmetadata", sync);
    v.addEventListener("loadeddata", sync);
    v.addEventListener("emptied", onEmptied);
    return () => {
      v.removeEventListener("loadedmetadata", sync);
      v.removeEventListener("loadeddata", sync);
      v.removeEventListener("emptied", onEmptied);
    };
  }, [open, current?.url, current?.id]);

  useEffect(() => {
    let resumeTimer: ReturnType<typeof setTimeout> | null = null;
    const onFs = () => {
      const fs = !!document.fullscreenElement;
      isFsRef.current = fs;
      setIsFs(fs);
      if (!open || current?.kind !== "live" || !isTvOrSilkUserAgent()) return;
      if (resumeTimer) clearTimeout(resumeTimer);
      resumeTimer = setTimeout(() => {
        resumeTimer = null;
        const el = videoRef.current;
        if (!el) return;
        const action = tvLiveFullscreenResumeAction({
          paused: el.paused,
          hasError: Boolean(el.error),
        });
        if (action === "none") return;
        playbackBreadcrumb(
          action === "reload" ? "tv_live_freeze_reload" : "tv_live_freeze_play",
          { reason: "fullscreen" }
        );
        applyTvLiveFreezeAction(action, hlsRef.current, el);
      }, 280);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => {
      if (resumeTimer) clearTimeout(resumeTimer);
      document.removeEventListener("fullscreenchange", onFs);
    };
  }, [open, current?.kind]);

  /** Exit any active fullscreen when the player overlay is closed. */
  useEffect(() => {
    if (open) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen().catch(() => {});
    }
    const vid = videoRef.current as VideoWebKit | null;
    if (isFsRef.current && vid) {
      try { vid.webkitExitFullscreen?.(); } catch { /* noop */ }
      try {
        if (vid.webkitPresentationMode === "fullscreen") {
          vid.webkitSetPresentationMode?.("inline");
        }
      } catch { /* noop */ }
    }
  }, [open]);

  /** iPhone / iPad Safari & Brave: native video fullscreen — no document.fullscreenElement. */
  useEffect(() => {
    if (!open) return;
    const v = videoRef.current as VideoWebKit | null;
    if (!v) return;
    const onBegin = () => {
      isFsRef.current = true;
      setIsFs(true);
    };
    const onEnd = () => {
      isFsRef.current = false;
      setIsFs(false);
    };
    v.addEventListener("webkitbeginfullscreen", onBegin);
    v.addEventListener("webkitendfullscreen", onEnd);
    return () => {
      v.removeEventListener("webkitbeginfullscreen", onBegin);
      v.removeEventListener("webkitendfullscreen", onEnd);
    };
  }, [open, current?.url]);

  const switchLevel = (lvl: number) => {
    const hls = hlsRef.current;
    if (!hls) return;
    userTouchedHlsQualityRef.current = true;
    userChoseAutoHlsQualityRef.current = lvl === -1;
    if (lvl === -1) {
      const cap = maxSafeLevelIndex(hls.levels);
      if (cap >= 0) {
        try {
          hls.autoLevelCapping = cap;
        } catch {
          /* noop */
        }
      }
    }
    hls.currentLevel = lvl;
    setCurrentLevel(lvl);
  };

  const switchSubtitle = (id: number) => {
    setActiveSubtitle(id);
    const hls = hlsRef.current;
    const v = videoRef.current;
    const chosen = subtitles.find((s) => s.id === id);
    if (hls) {
      try {
        hls.subtitleTrack = chosen?.source === "hls" ? chosen.id : -1;
      } catch {
        /* noop */
      }
    }
    if (!v) return;
    Array.from(v.textTracks).forEach((t, i) => {
      const want =
        chosen &&
        chosen.source !== "hls" &&
        chosen.id === NATIVE_SUBTITLE_ID_BASE + i;
      t.mode = want ? "showing" : "disabled";
    });
  };

  const switchAudioTrack = (id: number) => {
    const hls = hlsRef.current;
    if (!hls || id < 0 || id >= audioTracks.length) return;
    userPickedAudioTrackRef.current = true;
    try {
      hls.audioTrack = id;
    } catch {
      /* noop */
    }
    setActiveAudioTrack(id);
  };

  const switchPlaybackSpeed = useCallback((rate: number) => {
    const normalized = normalizePlaybackSpeed(rate);
    setPlaybackSpeed(normalized);
    writePreferredPlaybackSpeed(normalized);
    const v = videoRef.current;
    if (v) v.playbackRate = normalized;
  }, []);

  useEffect(() => {
    const v = videoRef.current;
    if (!v || !open) return;
    v.playbackRate = playbackSpeed;
  }, [open, current?.url, playbackSpeed]);

  const cleanupPlayerHistorySentinel = useCallback(() => {
    window.setTimeout(() => {
      if (usePlayer.getState().open) return;
      try {
        if (window.history.state?.playerOpen) {
          window.history.back();
        }
      } catch {
        /* noop */
      }
    }, 0);
  }, []);

  const requestClose = useCallback(() => {
    if (playerClosingRef.current) return;
    playerClosingRef.current = true;
    playerHistoryActiveRef.current = false;
    if (hideTimer.current) clearTimeout(hideTimer.current);
    cancelLiveMediaErrorDeferRef.current();
    deferredTeardownCancelRef.current?.();
    deferredTeardownCancelRef.current = null;
    const video = videoRef.current;
    if (video) pauseVideoElement(video);
    document.documentElement.classList.remove("player-immersive");
    setShowSettings(false);
    setShowSubs(false);
    setShowAudio(false);
    setShowShare(false);
    setShowEpg(false);
    setShowControls(true);
    close();
    cleanupPlayerHistorySentinel();
  }, [close, cleanupPlayerHistorySentinel]);

  useEffect(() => {
    if (open) playerClosingRef.current = false;
  }, [open]);

  const controlsHideDelayMs =
    tvBrowser || silkLikeClient ? 22_000 : 3000;

  const scheduleControlsHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (
        isPlayingRef.current &&
        !playerPanelsOpenRef.current
      ) {
        setShowControls(false);
      }
    }, controlsHideDelayMs);
  }, [controlsHideDelayMs]);

  useEffect(() => {
    showControlsRef.current = showControls;
  }, [showControls]);

  // Auto-hide controls (longer on TV — remotes rarely trigger mousemove)
  const wakeControls = useCallback(() => {
    setShowControls(true);
    scheduleControlsHide();
  }, [scheduleControlsHide]);

  /** Windows Chrome/Brave: mousemove fires hundreds of times/sec — throttle UI wake. */
  const pointerWakeGateRef = useRef(0);
  const onPlayerPointerActivity = useCallback(() => {
    const now = performance.now();
    if (chromiumDesktopClient && now - pointerWakeGateRef.current < 500) {
      if (showControlsRef.current) scheduleControlsHide();
      return;
    }
    pointerWakeGateRef.current = now;
    wakeControls();
  }, [chromiumDesktopClient, scheduleControlsHide, wakeControls]);

  /**
   * iOS: the video is `pointer-events: none` so taps reach this shell instead of
   * the compositor. A tap on empty video toggles play; taps on buttons do not.
   */
  const onPlayerSurfaceClick = useCallback(
    (e: React.MouseEvent<HTMLDivElement>) => {
      onPlayerPointerActivity();
      if (!appleMobileWebKit) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        t !== e.currentTarget &&
        t.closest(
          "button, a, input, textarea, select, label, [data-player-controls]"
        )
      ) {
        return;
      }
      togglePlay();
    },
    [appleMobileWebKit, onPlayerPointerActivity, togglePlay]
  );

  /** Series/movies often start playing after the first hide timer (loading, MKV probe). */
  useEffect(() => {
    if (!open || !isPlaying) return;
    scheduleControlsHide();
  }, [open, isPlaying, scheduleControlsHide]);

  const playerImmersive =
    isPlaying &&
    !showControls &&
    !showSettings &&
    !showSubs &&
    !showShare &&
    !showEpg;

  useEffect(() => {
    const root = document.documentElement;
    if (open && playerImmersive && (tvBrowser || silkLikeClient)) {
      root.classList.add("player-immersive");
      return () => root.classList.remove("player-immersive");
    }
    root.classList.remove("player-immersive");
    return undefined;
  }, [open, playerImmersive, tvBrowser, silkLikeClient]);

  const onVodGesturePointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (isLive) return;
      const v = videoRef.current;
      const strip = vodGestureStripRef.current;
      if (!v || !strip) return;
      const stack = document.elementsFromPoint(e.clientX, e.clientY);
      const chrome = stack.some(
        (el) =>
          el !== strip &&
          el instanceof Element &&
          !!el.closest("[data-player-controls], button, a, input")
      );
      if (chrome) return;
      const dur = getPlaybackDuration();
      if (!dur || !Number.isFinite(dur) || dur < 2) return;
      strip.setPointerCapture(e.pointerId);
      vodScrubbingRef.current = true;
      vodScrubPointerRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startTime: playbackTimeRef.current,
        moved: false,
      };
      wakeControls();
    },
    [isLive, wakeControls, getPlaybackDuration]
  );

  const onVodGesturePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = vodScrubPointerRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      const v = videoRef.current;
      const strip = vodGestureStripRef.current;
      if (!v || !strip) return;
      const dur = getPlaybackDuration();
      if (!dur || !Number.isFinite(dur) || dur <= 0) return;
      const dx = e.clientX - s.startX;
      if (Math.abs(dx) > 10) s.moved = true;
      if (!s.moved) return;
      const w = strip.getBoundingClientRect().width || 1;
      const frac = dx / w;
      setTime(Math.max(0, Math.min(dur - 0.25, s.startTime + frac * dur)));
      wakeControls();
    },
    [wakeControls, getPlaybackDuration]
  );

  const onVodGesturePointerUp = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = vodScrubPointerRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      const strip = vodGestureStripRef.current;
      if (strip) {
        try {
          strip.releasePointerCapture(e.pointerId);
        } catch {
          /* not captured */
        }
      }
      if (s.moved) {
        const dur = getPlaybackDuration();
        if (dur && Number.isFinite(dur)) {
          const strip = vodGestureStripRef.current;
          const w = strip?.getBoundingClientRect().width || 1;
          const frac = (e.clientX - s.startX) / w;
          // seekVideoTo owns the scrubbing gate until land.
          seekVideoTo(
            Math.max(0, Math.min(dur - 0.25, s.startTime + frac * dur))
          );
        } else {
          vodScrubbingRef.current = false;
        }
      } else {
        vodScrubbingRef.current = false;
        togglePlay();
      }
      vodScrubPointerRef.current = null;
      wakeControls();
    },
    [togglePlay, wakeControls, getPlaybackDuration, seekVideoTo]
  );

  const onVodGesturePointerCancel = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      const s = vodScrubPointerRef.current;
      if (!s || s.pointerId !== e.pointerId) return;
      onScrubCancel();
      vodScrubPointerRef.current = null;
      wakeControls();
    },
    [wakeControls, onScrubCancel]
  );

  useEffect(() => {
    if (!open) return;
    queueMicrotask(() => wakeControls());
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, [open, wakeControls]);

  // Keyboard shortcuts (TV remotes: volume keys, channel keys, ↑/↓ volume when not flipping)
  useEffect(() => {
    if (!open) return;
    const seekStep = tvBrowser ? 15 : 10;
    function onKey(e: KeyboardEvent) {
      const target = e.target as HTMLElement | undefined;
      if (target?.closest?.("input, textarea, select, [contenteditable=true]")) {
        return;
      }
      // Escape OR TV Back button (Backspace / BrowserBack / GoBack):
      // exit fullscreen first, then close the player overlay.
      const isBackKey =
        e.key === "Escape" ||
        e.key === "Backspace" ||
        e.key === "BrowserBack" ||
        e.key === "GoBack";
      if (isBackKey) {
        if (document.fullscreenElement) {
          void document.exitFullscreen();
          return;
        }
        const vid = videoRef.current as VideoWebKit | null;
        if (isFsRef.current && vid) {
          if (typeof vid.webkitExitFullscreen === "function") {
            try {
              vid.webkitExitFullscreen();
            } catch {
              /* noop */
            }
            return;
          }
          if (
            vid.webkitPresentationMode === "fullscreen" &&
            typeof vid.webkitSetPresentationMode === "function"
          ) {
            try {
              vid.webkitSetPresentationMode("inline");
            } catch {
              /* noop */
            }
            return;
          }
        }
        if (e.key === "Escape" || e.key === "Backspace") {
          e.preventDefault();
          requestClose();
          return;
        }
        if (e.key === "BrowserBack" || e.key === "GoBack") {
          e.preventDefault();
          requestClose();
        }
        return;
      }
      if (
        isPlayPauseShortcutKey(e.key) &&
        !isPlayerControlKeyboardTarget(e.target)
      ) {
        e.preventDefault();
        togglePlay();
      }

      if (livingRoomPlayback) {
        const k = e.key;
        if (
          k === "AudioVolumeUp" ||
          k === "AudioVolumeDown" ||
          k === "VolumeUp" ||
          k === "VolumeDown"
        ) {
          e.preventDefault();
          const v = videoRef.current;
          if (v) {
            const up = k === "AudioVolumeUp" || k === "VolumeUp";
            v.volume = Math.min(1, Math.max(0, v.volume + (up ? 0.08 : -0.08)));
            if (v.volume > 0) v.muted = false;
          }
          wakeControls();
          return;
        }
      }

      if (getIptvSubscriptionGateSnapshot().blocked) {
        const zap = liveChannelFlipKeyDelta(e.key, e.keyCode);
        if (zap !== null) {
          e.preventDefault();
          return;
        }
      }

      if (flipWithArrowKeys) {
        const zap = liveChannelFlipKeyDelta(e.key, e.keyCode);
        if (zap !== null) {
          e.preventDefault();
          doFlip(zap);
          wakeControls();
          return;
        }
      }

      if (
        !flipWithArrowKeys &&
        livingRoomPlayback &&
        (e.key === "ArrowUp" || e.key === "PageUp")
      ) {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          v.volume = Math.min(1, v.volume + 0.08);
          if (v.volume > 0) v.muted = false;
        }
      } else if (
        !flipWithArrowKeys &&
        livingRoomPlayback &&
        (e.key === "ArrowDown" || e.key === "PageDown")
      ) {
        e.preventDefault();
        const v = videoRef.current;
        if (v) {
          v.volume = Math.max(0, v.volume - 0.08);
        }
      }

      const arrowSeek = vodArrowSeekDeltaSec(e.key, { isLive, seekStep });
      if (arrowSeek != null) {
        e.preventDefault();
        seek(arrowSeek);
      }
      if (e.key.toLowerCase() === "m") setMute(!muted);
      if (e.key.toLowerCase() === "f") fullscreenGestureToggle();
      if (e.key.toLowerCase() === "p" && (pipReady || isPip)) togglePip();
      wakeControls();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    open,
    requestClose,
    togglePlay,
    seek,
    setMute,
    muted,
    fullscreenGestureToggle,
    togglePip,
    pipReady,
    isPip,
    wakeControls,
    isLive,
    flipWithArrowKeys,
    doFlip,
    livingRoomPlayback,
  ]);

  /**
   * Hardware Back button on Android TV / Fire TV sends a popstate event
   * (browser navigates back in history) rather than a keydown.
   * When the player is open, intercept that navigation: exit fullscreen first,
   * then close the overlay, and push the state back so the URL is unchanged.
   */
  useEffect(() => {
    if (!open) return;
    playerHistoryActiveRef.current = true;
    window.history.pushState({ playerOpen: true }, "");
    const onPopState = () => {
      if (document.fullscreenElement) {
        void document.exitFullscreen().catch(() => {});
        window.history.pushState({ playerOpen: true }, "");
        playerHistoryActiveRef.current = true;
        return;
      }
      const vid = videoRef.current as VideoWebKit | null;
      if (isFsRef.current && vid) {
        try { vid.webkitExitFullscreen?.(); } catch { /* noop */ }
        window.history.pushState({ playerOpen: true }, "");
        playerHistoryActiveRef.current = true;
        return;
      }
      playerHistoryActiveRef.current = false;
      requestClose();
    };
    window.addEventListener("popstate", onPopState);
    return () => {
      window.removeEventListener("popstate", onPopState);
      if (!playerHistoryActiveRef.current) return;
      playerHistoryActiveRef.current = false;
      cleanupPlayerHistorySentinel();
    };
  }, [open, requestClose, cleanupPlayerHistorySentinel]);

  const effectiveVodDuration = resolveEffectiveVodDuration({
    isLive,
    titleDurationSec: vodTotalSec,
    mediaDurationSec: duration,
    mediaClockSec,
  });

  const hideAdult = usePrefs((s) => s.hideAdult);
  const parentalUnlocked = usePrefs((s) => s.parentalUnlocked);
  const movieCollection = useMovieCollection({
    enabled: open && current?.kind === "movie",
    creds,
    title: current?.kind === "movie" ? current.title : "",
    year: current?.kind === "movie" ? current.subtitle : undefined,
    tmdbId: current?.kind === "movie" ? current.tmdbId : undefined,
    streamId: current?.kind === "movie" ? current.id : undefined,
    safe: hideAdult && !parentalUnlocked,
  });
  const nextMovieSource = useMemo((): PlayerSource | null => {
    const next = movieCollection.next;
    if (!creds || current?.kind !== "movie" || !next) return null;
    return {
      kind: "movie",
      id: next.streamId,
      title: next.catalogName,
      subtitle: next.year,
      poster: buildImageProxy(next.catalogIcon || next.posterUrl || undefined),
      url: buildMoviePlayUrl(creds, {
        stream_id: next.streamId,
        container_extension: next.containerExtension,
        direct_source: next.directSource,
      }),
      containerExt: next.containerExtension,
      tmdbId: String(next.tmdbId),
    };
  }, [movieCollection.next, creds, current?.kind]);
  const nextMovieIcon = movieCollection.next?.catalogIcon;

  const playNextTitle = useCallback(() => {
    if (current?.kind === "series") {
      const next = getSeriesNextEpisode(playlist, index);
      if (next && playlist) {
        play(next, { playlist });
        setFlipPing((n) => n + 1);
        if (flipOverlayTimer.current) clearTimeout(flipOverlayTimer.current);
        flipOverlayTimer.current = setTimeout(() => setFlipPing(0), 1400);
        return;
      }
      doFlip(1, true);
      return;
    }
    if (!nextMovieSource) return;
    play(nextMovieSource);
    usePrefs.getState().addRecent({
      kind: "movie",
      id: nextMovieSource.id,
      name: nextMovieSource.title,
      icon: nextMovieIcon,
      meta: nextMovieSource.containerExt
        ? { containerExt: nextMovieSource.containerExt }
        : undefined,
    });
  }, [current?.kind, doFlip, playlist, index, nextMovieSource, nextMovieIcon, play]);

  const autoplayNext = usePlayerAutoplayNext({
    open,
    current,
    playlist,
    index,
    timeSec: time,
    durationSec: vodTotalSec,
    creditsStartSec: vodCues.creditsStartSec,
    creditsExact: vodCues.creditsExact,
    seeking: vodSeekInFlight,
    videoRef,
    onPlayNext: playNextTitle,
    nextSource: nextMovieSource,
  });

  const nextEpisodeUrl = autoplayNext.nextEpisode?.url ?? null;
  useEffect(() => {
    const next = autoplayNext.nextEpisode;
    if (!open || !autoplayNext.visible || !next) return;
    let stopped = false;
    const tryWarm = () => {
      if (stopped || warmStartedForRef.current === next.url) return;
      const durationSec =
        vodDurationHintRef.current > 1
          ? vodDurationHintRef.current
          : vodTotalSec;
      if (
        !nextEpisodeWarmAllowed({
          sourcePct: vodSourcePctRef.current,
          encodedAbsSec: vodStartOffsetRef.current + vodEncodedSecRef.current,
          durationSec,
        })
      ) {
        return;
      }
      warmStartedForRef.current = next.url;
      warmedNextUrlRef.current = next.url;
      warmSeriesPlaylistNeighbor(next, {
        compatMse: tvBrowser || silkLikeClient,
      });
    };
    const startId = window.setTimeout(tryWarm, 1200);
    const pollId = window.setInterval(tryWarm, 4000);
    return () => {
      stopped = true;
      window.clearTimeout(startId);
      window.clearInterval(pollId);
    };
  }, [
    open,
    autoplayNext.visible,
    nextEpisodeUrl,
    autoplayNext.nextEpisode,
    vodTotalSec,
    tvBrowser,
    silkLikeClient,
  ]);

  useEffect(() => {
    const warmed = warmedNextUrlRef.current;
    if (!warmed) return;
    if (current?.url === warmed) {
      warmedNextUrlRef.current = null;
      warmStartedForRef.current = null;
      return;
    }
    if (!autoplayNext.dismissed) return;
    warmedNextUrlRef.current = null;
    warmStartedForRef.current = null;
    releaseVodTranscodeWarm(warmed);
  }, [autoplayNext.dismissed, current?.url]);

  useEffect(() => {
    if (open) return;
    const warmed = warmedNextUrlRef.current;
    if (!warmed) return;
    warmedNextUrlRef.current = null;
    warmStartedForRef.current = null;
    releaseVodTranscodeWarm(warmed);
  }, [open]);

  const skipIntro = useCallback(() => {
    const cue = vodCues.skipIntro;
    if (!cue) return;
    vodCues.rememberIntro(cue.span);
    vodCues.dismissSkipIntro();
    seekVideoTo(cue.targetSec);
  }, [vodCues, seekVideoTo]);

  const progress =
    effectiveVodDuration > 0 ? (time / effectiveVodDuration) * 100 : 0;
  const bufferedProgress =
    effectiveVodDuration > 0 ? (buffered / effectiveVodDuration) * 100 : 0;

  const qualityLabel = useMemo(() => {
    if (currentLevel === -1) return "Auto";
    const l = levels[currentLevel];
    if (!l) return "Auto";
    return hlsRenditionLabel(l, currentLevel);
  }, [currentLevel, levels]);

  const onCastStarted = useCallback(() => setShowShare(false), []);

  const { castSenderState, castActionMessage, castSessionConnected, cast } =
    usePlayerCast({
      open,
      showShare,
      silkLikeClient,
      castMedia,
      current,
      onCastStarted,
    });

  const tvSafeUrl = useMemo(() => {
    if (typeof window === "undefined") return null;
    const proxyUrl = vodPlaybackUrl ?? current?.url ?? null;
    return buildTvSafeStreamCopyUrl({
      origin: window.location.origin,
      proxyPlaybackUrl: proxyUrl,
      castUrl: castMedia?.url ?? null,
    });
  }, [vodPlaybackUrl, current?.url, castMedia?.url]);

  const [airPlayAvailable, setAirPlayAvailable] = useState(false);

  useEffect(() => {
    if (!open || !current) {
      queueMicrotask(() => setAirPlayAvailable(false));
      return;
    }
    if (!isAppleMobileWebKitDevice()) {
      queueMicrotask(() => setAirPlayAvailable(false));
      return;
    }
    const v = videoRef.current;
    if (!v) return;

    const onAvailability = (e: Event) => {
      const avail = (e as Event & { availability?: string }).availability;
      setAirPlayAvailable(avail === "available");
    };
    v.addEventListener(
      "webkitplaybacktargetavailabilitychanged",
      onAvailability
    );
    // Optimistic: picker may still work even before the event fires.
    setAirPlayAvailable(
      typeof (v as VideoWebKit).webkitShowPlaybackTargetPicker === "function"
    );
    return () => {
      v.removeEventListener(
        "webkitplaybacktargetavailabilitychanged",
        onAvailability
      );
    };
  }, [open, current]);

  const showAirPlayPicker = useCallback(() => {
    const v = videoRef.current as VideoWebKit | null;
    if (!v?.webkitShowPlaybackTargetPicker) return;
    try {
      v.webkitShowPlaybackTargetPicker();
    } catch {
      /* gesture / unsupported */
    }
  }, []);

  const copyTvSafeUrl = useCallback(async () => {
    if (!tvSafeUrl) return;
    try {
      await navigator.clipboard.writeText(tvSafeUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* noop */
    }
  }, [tvSafeUrl]);

  const copyDirectUrl = useCallback(async () => {
    if (!directUrl) return;
    try {
      await navigator.clipboard.writeText(directUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      /* noop */
    }
  }, [directUrl]);

  const copyPageUrl = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopiedPageUrl(true);
      setTimeout(() => setCopiedPageUrl(false), 1500);
    } catch {
      /* noop */
    }
  }, []);

  /** Live only: soft reload without closing the player (hls.js restarts load; native resets `<video src>`). */
  const reloadLiveStream = useCallback(() => {
    if (current?.kind !== "live") return;
    const el = videoRef.current;
    if (liveMpegtsActiveRef.current) {
      setLoading(true);
      setPlaybackRetryKey((k) => k + 1);
      return;
    }
    const url = withLiveHlsCompatMse(current.url, true);
    if (!el || !url) return;
    const hls = hlsRef.current;
    try {
      if (hls) {
        applySoftLiveHlsRecovery(hls, el, hlsLiveEdgeRestartGateRef);
        return;
      }
      el.pause();
      detachVideoElement(el);
      el.src = url;
      voidSafeVideoPlay(el);
    } catch {
      /* noop */
    }
  }, [current]);

  const chromiumPlaybackHint = useMemo(
    () => chromiumWalletExtensionPlaybackHint(),
    []
  );

  /**
   * Try again — live: soft hls.js reload first (one tap, keeps pipeline warm).
   * Second tap on the same channel does a full pipeline reset.
   */
  const recoverPlaybackFromError = useCallback(() => {
    livePlaybackRecoveryGenRef.current += 1;
    livePlaybackErrorSuppressUntilRef.current = performance.now() + 12_000;
    cancelLiveMediaErrorDeferRef.current();

    setError(null);
    streamSupportRequestIdRef.current = null;
    setStreamSupportRequestId(null);
    setStalled(false);
    setNeedsTapToPlay(false);
    setLoading(true);

    if (current?.kind === "live") {
      liveTryAgainStrikeRef.current += 1;
      const useFullReinit = liveTryAgainStrikeRef.current >= 2;
      const el = videoRef.current;
      const hls = hlsRef.current;
      if (!useFullReinit && hls && el) {
        try {
          applySoftLiveHlsRecovery(hls, el, hlsLiveEdgeRestartGateRef);
          playbackBreadcrumb("try_again_soft", { channelId: current.id });
          return;
        } catch {
          /* fall through to full reinit */
        }
      }
      playbackBreadcrumb("try_again_full", { channelId: current.id });
      liveTryAgainStrikeRef.current = 0;
      if (el) {
        try {
          resetVideoElement(el);
        } catch {
          /* noop */
        }
      }
      if (hlsRef.current) {
        try {
          hlsRef.current.stopLoad();
          hlsRef.current.destroy();
        } catch {
          /* noop */
        }
        hlsRef.current = null;
      }
      userChoseAutoHlsQualityRef.current = false;
      userTouchedHlsQualityRef.current = false;
      setPlaybackRetryKey((k) => k + 1);
      return;
    }
    retryPlayback();
  }, [current, retryPlayback]);

  /**
   * Stall watchdog only — gentle nudge without `startLoad(-1)` or full pipeline reset
   * (those caused visible forward/backward jumps during otherwise OK playback).
   */
  const autoRecoverLiveStall = useCallback(() => {
    if (current?.kind !== "live") return;
    const el = videoRef.current;
    if (!el) return;
    livePlaybackErrorSuppressUntilRef.current = performance.now() + 8_000;
    setStalled(false);
    const hls = hlsRef.current;
    if (hls) {
      try {
        if (isTvOrSilkUserAgent()) {
          reloadTvLiveAtPlayhead(hls, el);
        } else {
          applyGentleLiveHlsRecovery(hls, el);
        }
      } catch {
        voidSafeVideoPlay(el);
      }
      return;
    }
    voidSafeVideoPlay(el);
  }, [current?.kind, videoRef, hlsRef]);

  usePlayerStallEscalation({
    open,
    stalled,
    isLive,
    current,
    videoRef,
    onAutoRecover: autoRecoverLiveStall,
    setStalled,
    setLoading,
    setError,
  });

  // EPG: derive now-playing for live
  const nowEpg = useMemo(() => {
    const list = epgHeaderListings;
    const nowSec = Math.floor(clockMs / 1000);
    return pickHeaderNowListing(list, nowSec);
  }, [epgHeaderListings, clockMs]);

  const instantPlayerTransition =
    quickVodPlayerOpen ||
    mobileLikeViewport ||
    chromiumDesktopClient ||
    tvBrowser ||
    silkLikeClient;
  const shownMuted = playerChromeShowsMuted({
    muted,
    volume,
    volumeControllable: !appleMobileWebKit,
  });

  return (
    <AnimatePresence>
      {open && current && (
        <PlayerBackdrop
          key="player"
          instantTransition={instantPlayerTransition || appleMobileWebKit}
        >
          <motion.div
            initial={
              instantPlayerTransition || appleMobileWebKit || isEmbedVod
                ? false
                : { scale: 0.96, y: 20 }
            }
            animate={
              appleMobileWebKit || isEmbedVod
                ? { opacity: 1 }
                : { scale: 1, y: 0 }
            }
            exit={
              instantPlayerTransition || isEmbedVod
                ? undefined
                : { scale: 0.96, y: 20 }
            }
            transition={{
              duration: instantPlayerTransition ? 0 : 0.22,
              ease: [0.2, 0.8, 0.2, 1],
            }}
            ref={containerRef}
            onMouseMove={onPlayerPointerActivity}
            onClick={onPlayerSurfaceClick}
            className={cn(
              "relative isolate bg-black w-full max-w-[1400px] flex-1 min-h-0 sm:flex-none sm:[aspect-ratio:16/9] max-h-[100dvh] sm:max-h-[calc(100vh-3rem)] rounded-none sm:rounded-2xl overflow-hidden border border-white/10 shadow-[0_40px_120px_rgba(0,0,0,0.7)]",
              "select-none",
              chromiumDesktopClient && "player-chromium-live-surface",
              appleMobileWebKit && "player-ios-surface",
              isEmbedVod && PLAYER_EMBED_PLAYBACK_ROOT_CLASS,
              playerImmersive && (tvBrowser || silkLikeClient) && "player-immersive-surface"
            )}
          >
            {isBraveOnAppleMobile() && !dismissBraveFullscreenBanner && (
              <div
                id="brave-ios-fullscreen-notice"
                className="absolute top-0 inset-x-0 z-[75] flex flex-wrap items-start gap-2 border-b border-amber-500/35 bg-amber-950/92 px-3 py-2.5 text-[13px] leading-snug text-amber-50/95 pointer-events-auto sm:text-sm"
              >
                <Info
                  className="size-4 shrink-0 text-amber-400 mt-0.5"
                  aria-hidden
                />
                <p className="min-w-0 flex-1">
                  Apple limits fullscreen video in Brave on iPhone — only Safari
                  gets the system fullscreen player here. Use{" "}
                  <strong className="text-white">Share → Open in Safari</strong>{" "}
                  for fullscreen, or paste the copied link into Safari.
                </p>
                <div className="flex shrink-0 items-center gap-1.5 self-center">
                  <button
                    type="button"
                    onClick={() => void copyPageUrl()}
                    className="rounded-lg bg-white/10 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-white/15"
                  >
                    {copiedPageUrl ? "Copied" : "Copy page link"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDismissBraveFullscreenBanner(true)}
                    className="rounded-lg px-2 py-1.5 text-xs text-amber-200/90 hover:bg-white/10 hover:text-white"
                  >
                    Dismiss
                  </button>
                </div>
              </div>
            )}

            {showVodPrepare && posterSrc ? (
              <div
                className="absolute inset-0 z-[5] bg-cover bg-center scale-105"
                style={{ backgroundImage: `url("${posterSrc}")` }}
                aria-hidden
              />
            ) : null}

            {isEmbedVod ? null : (
            <video
              ref={videoRef}
              poster={isLive || showVodPrepare || isEmbedVod ? undefined : posterSrc}
              playsInline
              controls={false}
              preload={silkLikeClient ? "metadata" : "auto"}
              autoPlay={!isEmbedVod}
              onClick={appleMobileWebKit || isEmbedVod ? undefined : togglePlay}
              className={cn(
                "size-full max-h-[100dvh] object-contain bg-black",
                showVodPrepare && "opacity-0 transition-opacity duration-300",
                !showVodPrepare && !isEmbedVod && "opacity-100",
                isEmbedVod && "opacity-0 pointer-events-none",
                appleMobileWebKit && !isEmbedVod && "pointer-events-none",
                playerImmersive && (tvBrowser || silkLikeClient)
                  ? "cursor-none"
                  : !isEmbedVod && "cursor-pointer"
              )}
            />
            )}

            {isEmbedVod && current?.url ? (
              <PlayerEmbedSurface
                src={current.url}
                proxySrc={current.embedProxyUrl}
                sourceName={current.sourceLabel}
                muted={muted}
                autoplay
                catalogProviderMode={catalogProviderPlayback}
                embedSandbox={current.embedSandbox !== false}
                onProviderLoadOptimizing={() => {
                  providerPlaybackDispatchRef.current({ type: "optimizing" });
                }}
                onBack={requestClose}
                onFullscreen={fullscreenGestureToggle}
                onPlaybackFailed={() => {
                  if (embedPlayheadSecRef.current > 0.5) {
                    vodTimelineHoldRef.current = {
                      absoluteTimeSec: embedPlayheadSecRef.current,
                      startOffsetSec: 0,
                      durationSec: current.durationSec,
                    };
                  }
                  advancePlaybackFallbackWithToast({});
                }}
                onTryAnotherSource={
                  (current.playbackFallbacks?.length ?? 0) > 0
                    ? () => {
                        if (embedPlayheadSecRef.current > 0.5) {
                          vodTimelineHoldRef.current = {
                            absoluteTimeSec: embedPlayheadSecRef.current,
                            startOffsetSec: 0,
                            durationSec: current.durationSec,
                          };
                        }
                        advancePlaybackFallbackWithToast({});
                      }
                    : undefined
                }
                onEmbedStarted={() => {
                  providerPlaybackDispatchRef.current({ type: "playing" });
                  if (!current) return;
                  recordCatalogSourcesPlayback(current);
                  if (!creds || current.kind === "live") return;
                  const resumeKey = vodResumeStorageKey(
                    browseAccountKey(creds),
                    current
                  );
                  if (!resumeKey) return;
                  const stored = usePrefs.getState().getVodResume(resumeKey);
                  if (stored == null || stored < 1) {
                    applyVodResumePersist(resumeKey, { type: "save", seconds: 1 });
                  }
                }}
                onEmbedProgress={(sec) => {
                  embedPlayheadSecRef.current = sec;
                  if (!creds || !current || current.kind === "live") return;
                  const resumeKey = vodResumeStorageKey(
                    browseAccountKey(creds),
                    current
                  );
                  if (!resumeKey) return;
                  const dur =
                    current.durationSec != null && current.durationSec > 0
                      ? current.durationSec
                      : Math.max(sec + 120, 3600);
                  applyVodResumePersist(
                    resumeKey,
                    decideVodResumePersist(sec, dur)
                  );
                  recordCatalogSourcesPlayback(current);
                }}
              />
            ) : null}

            {(livingRoomPlayback || mobileLikeViewport) && !showControls && (
              <button
                type="button"
                data-tv-card-root
                onPointerUp={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  e.preventDefault();
                  requestClose();
                }}
                aria-label="Close player"
                title="Close"
                className="absolute top-4 right-4 z-[25] size-11 grid place-items-center rounded-xl bg-black/55 border border-white/15 text-white hover:bg-black/70 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 pointer-events-auto touch-manipulation"
              >
                <X className="size-5" />
              </button>
            )}

            <VodPrepareOverlay
              visible={showVodPrepare}
              title={current.title}
              subtitle={current.subtitle}
              poster={posterSrc}
              startedAtMs={vodPrepStartedAt}
              progress={vodPrepProgress}
            />

            {vodSeekInFlight && !error && (
              <div
                className="pointer-events-none absolute inset-x-0 top-14 z-[9] flex justify-center px-4"
                aria-live="polite"
              >
                <div className="rounded-full border border-white/15 bg-black/75 px-4 py-2 text-sm text-white/90 shadow-lg backdrop-blur-sm">
                  Seeking to{" "}
                  {formatTime(vodSeekTargetSec ?? time)}
                  <span className="text-white/55"> — encoding from your provider</span>
                </div>
              </div>
            )}

            {!isLive &&
              !isEmbedVod &&
              !error &&
              effectiveVodDuration > 2 && (
                <div
                  ref={vodGestureStripRef}
                  className="absolute bottom-0 left-0 right-0 z-[1] h-[30%] max-h-52 cursor-ew-resize touch-none select-none"
                  style={{ touchAction: "none" }}
                  aria-hidden
                  onPointerDown={onVodGesturePointerDown}
                  onPointerMove={onVodGesturePointerMove}
                  onPointerUp={onVodGesturePointerUp}
                  onPointerCancel={onVodGesturePointerCancel}
                  onLostPointerCapture={() => {
                    vodScrubPointerRef.current = null;
                  }}
                >
                  <span className="pointer-events-none absolute bottom-2 left-1/2 -translate-x-1/2 max-w-[90%] text-center text-[10px] font-medium text-white/50 opacity-0 [@media(pointer:coarse)]:opacity-100">
                    Drag horizontally to seek
                  </span>
                </div>
              )}

            {/* Loading spinner (hidden during server-prep overlay) */}
            <AnimatePresence>
              {loading &&
                !isEmbedVod &&
                !showVodPrepare &&
                !vodSeekInFlight &&
                !error &&
                !needsTapToPlay &&
                !stalled && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="pointer-events-none absolute inset-0 grid place-items-center"
                >
                  <div className="flex flex-col items-center gap-3">
                    <div className="size-12 border-2 border-white/20 border-t-(--brand-2) rounded-full animate-spin" />
                    {playbackUrlUsesLiveBrowserTranscode(liveRemuxUrl ?? "") ? (
                      <p className="max-w-xs px-6 text-center text-sm text-white/80">
                        Making this channel playable on your phone…
                      </p>
                    ) : null}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Tap to play / unmute overlay */}
            {needsTapToPlay && !error && !isEmbedVod && (
              <button
                type="button"
                onClick={async (e) => {
                  e.stopPropagation();
                  const v = videoRef.current;
                  if (!v) return;
                  applyElementMuted(v, false);
                  setMuted(false);
                  try {
                    await safeVideoPlay(v);
                    setNeedsTapToPlay(false);
                  } catch {
                    // Unmute was rejected. Leave the prompt up so playback
                    // does not continue with the soundtrack forced off.
                    applyElementMuted(v, true);
                    setMuted(true);
                    try {
                      await safeVideoPlay(v);
                    } catch {
                      /* noop */
                    }
                  }
                }}
                className="absolute inset-0 z-[7] grid place-items-center bg-black/55"
              >
                <div className="text-center px-6">
                  <div className="size-16 rounded-full btn-brand grid place-items-center mx-auto mb-3 shadow-[0_20px_60px_rgba(124,92,255,0.4)]">
                    <Play className="size-7 fill-white" />
                  </div>
                  <div className="text-white text-sm">
                    Tap to start with sound
                  </div>
                </div>
              </button>
            )}

            {subscriptionPlaybackBlocked && (
              <IptvSubscriptionExpiredOverlay
                headline={subscriptionGate.headline}
                manualChecking={subscriptionGate.manualChecking}
                checkAgainAvailable={subscriptionGate.checkAgainAvailable}
                onCheckAgain={handleSubscriptionRecheck}
              />
            )}

            {stalled && !isEmbedVod && !error && !showVodPrepare && !subscriptionPlaybackBlocked && (
              <PlayerStallOverlay
                isLive={isLive}
                vodTranscodeBoost={vodTranscodeBoost}
                extensionHint={chromiumPlaybackHint}
                copied={copied}
                hasDirectUrl={!!directUrl}
                onTryAgain={() => recoverPlaybackFromError()}
                onCopyUrl={() => void copyDirectUrl()}
                onClose={requestClose}
              />
            )}

            {/* Safari / WebKit: audio decoding but no video surface (poster/HLS/compositor or audio-only variant). */}
            {liveAudioNoPicture && isLive && !error && (
              <div className="absolute inset-x-0 bottom-24 mx-auto max-w-lg px-4 z-[5]">
                <div className="glass rounded-xl px-4 py-3 text-center border border-amber-400/25">
                  <div className="text-amber-100 text-sm font-medium">
                    Hearing audio but no picture
                  </div>
                  <div className="text-white/75 text-xs mt-1 leading-snug">
                    Some IPTV feeds expose sound without a drawable video track in mobile
                    browsers (HLS variants or codecs WebKit won&apos;t paint). We&apos;re
                    trying to reload on a safer quality — tap Try again if the picture
                    stays frozen.
                  </div>
                  <button
                    type="button"
                    onClick={() => recoverPlaybackFromError()}
                    className="mt-3 px-4 py-2 rounded-lg btn-brand text-sm"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}

            {/* Error state */}
            {error && !isEmbedVod && !subscriptionPlaybackBlocked && (
              <div className="absolute inset-0 z-[7] grid place-items-center bg-black/70">
                <div className="max-w-md text-center px-6">
                  <div className="text-red-400 text-sm mb-2">
                    Unable to play
                  </div>
                  <div className="text-white/85 text-base line-clamp-6 break-words">
                    {humanizePlaybackErrorResponse(error, error)}
                  </div>
                  {chromiumPlaybackHint ? (
                    <p className="text-white/55 text-xs mt-3 leading-snug">
                      {chromiumPlaybackHint}
                    </p>
                  ) : null}
                  {streamSupportRequestId ? (
                    <div className="text-white/45 text-xs mt-3 font-mono break-all">
                      Reference: {streamSupportRequestId}
                    </div>
                  ) : null}
                  <div className="mt-5 flex flex-wrap gap-2 justify-center">
                    <button
                      onClick={() => recoverPlaybackFromError()}
                      className="px-4 py-2 rounded-lg btn-brand text-sm"
                    >
                      Try again
                    </button>
                    {directUrl ? (
                      <button
                        type="button"
                        onClick={() => void copyDirectUrl()}
                        className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm"
                      >
                        {copied ? "Copied" : "Copy stream URL"}
                      </button>
                    ) : null}
                    <button
                      type="button"
                      onClick={requestClose}
                      className="px-4 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-sm"
                    >
                      Close
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Top bar */}
            <AnimatePresence>
              {showControls && !isEmbedVod && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  data-player-controls=""
                  onKeyDown={swallowRemoteActivateKeys}
                  onPointerDown={swallowControlPointer}
                  onClick={swallowControlPointer}
                  className="absolute top-0 inset-x-0 z-[8] p-4 sm:p-5 bg-gradient-to-b from-black/80 to-transparent flex items-start justify-between gap-4"
                >
                  <div className="min-w-0">
                    {isLive && (
                      <div className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider px-2 py-1 rounded-md bg-red-500/90 text-white mb-1.5">
                        <span className="size-1.5 rounded-full bg-white animate-pulse" />
                        Live
                      </div>
                    )}
                    <div className="text-white text-base sm:text-lg font-semibold truncate">
                      {current.title}
                    </div>
                    {isLive && nowEpg ? (
                      <div className="text-white/70 text-xs truncate">
                        Now: {decodeEpgText(nowEpg.title)}
                      </div>
                    ) : (
                      <>
                        {current.subtitle ? (
                          <div className="text-white/60 text-xs truncate">
                            {current.subtitle}
                          </div>
                        ) : null}
                        {current.sourceLabel && current.kind !== "live" ? (
                          <div className="text-white/50 text-[10px] uppercase tracking-wide mt-1 truncate">
                            Source: {current.sourceLabel}
                          </div>
                        ) : null}
                      </>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {flipWithArrowKeys && (
                      <>
                        <button
                          type="button"
                          data-player-controls=""
                          onPointerUp={(e) => {
                            if (e.button !== 0) return;
                            activateFlipControl(e, () => doFlip(-1, true));
                          }}
                          onClick={(e) =>
                            activateFlipControl(e, () => doFlip(-1, true))
                          }
                          onKeyDown={(e) => {
                            if (!isRemoteActivateKey(e.key)) return;
                            activateFlipControl(e, () => doFlip(-1, true));
                          }}
                          aria-label={
                            playlist?.kind === "series"
                              ? "Previous episode"
                              : "Previous channel"
                          }
                          title={
                            playlist?.kind === "series"
                              ? "Previous episode (↑)"
                              : "Previous channel (↑)"
                          }
                          className={flipControlClass}
                        >
                          <ChevronUp
                            className={livingRoomPlayback ? "size-5" : "size-4"}
                          />
                        </button>
                        <button
                          type="button"
                          data-player-controls=""
                          onPointerUp={(e) => {
                            if (e.button !== 0) return;
                            activateFlipControl(e, () => doFlip(1, true));
                          }}
                          onClick={(e) =>
                            activateFlipControl(e, () => doFlip(1, true))
                          }
                          onKeyDown={(e) => {
                            if (!isRemoteActivateKey(e.key)) return;
                            activateFlipControl(e, () => doFlip(1, true));
                          }}
                          aria-label={
                            playlist?.kind === "series"
                              ? "Next episode"
                              : "Next channel"
                          }
                          title={
                            playlist?.kind === "series"
                              ? "Next episode (↓)"
                              : "Next channel (↓)"
                          }
                          className={flipControlClass}
                        >
                          <ChevronDown
                            className={livingRoomPlayback ? "size-5" : "size-4"}
                          />
                        </button>
                        <div className="w-px h-5 bg-white/15 mx-0.5 shrink-0" />
                      </>
                    )}
                    {(tvBrowser || silkLikeClient) && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (hideTimer.current) clearTimeout(hideTimer.current);
                          setShowSettings(false);
                          setShowSubs(false);
                          setShowAudio(false);
                          setShowShare(false);
                          setShowEpg(false);
                          setShowControls(false);
                        }}
                        aria-label="Hide playback controls"
                        title="Hide toolbar"
                        className="size-9 grid place-items-center rounded-lg bg-white/10 hover:bg-white/20 text-white"
                      >
                        <PanelBottomClose className="size-4" />
                      </button>
                    )}
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        requestClose();
                      }}
                      aria-label="Close"
                      className="size-9 grid place-items-center rounded-lg bg-white/10 hover:bg-white/20 text-white"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            {/* Channel-flip overlay: brief peek of the just-switched channel */}
            <AnimatePresence>
              {flipPing > 0 && flipWithArrowKeys && current && (
                <motion.div
                  key={`flip-${flipPing}`}
                  initial={{ opacity: 0, scale: 0.92, y: -8 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96, y: -4 }}
                  transition={{ duration: 0.18, ease: [0.2, 0.8, 0.2, 1] }}
                  className="pointer-events-none absolute top-20 sm:top-24 left-1/2 -translate-x-1/2 z-20 max-w-[90%]"
                >
                  <div className="flex items-start gap-3 px-4 py-2.5 rounded-2xl bg-black/80 border border-white/15 shadow-xl">
                    <div className="text-[11px] font-mono text-white/60 tabular-nums shrink-0 pt-0.5">
                      {index + 1} / {playlist?.items.length}
                    </div>
                    <div className="w-px h-5 bg-white/15 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-white text-sm font-semibold truncate max-w-[60vw]">
                        {current.title}
                      </div>
                      {playlist?.kind === "series" && current.subtitle && (
                        <div className="text-white/75 text-xs truncate max-w-[60vw] mt-0.5">
                          {current.subtitle}
                        </div>
                      )}
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <PlayerSkipIntroButton
              visible={!!vodCues.skipIntro && !autoplayNext.visible}
              label={vodCues.skipIntro?.label ?? "Skip intro"}
              onSkip={skipIntro}
            />

            <PlayerAutoplayNextOverlay
              visible={autoplayNext.visible}
              nextEpisode={autoplayNext.nextEpisode}
              countdownSec={autoplayNext.countdownSec}
              countdownTotalSec={autoplayNext.countdownTotalSec}
              onPlayNextNow={autoplayNext.playNextNow}
              onCancel={autoplayNext.cancelAutoplay}
              onWatchCredits={autoplayNext.watchCredits}
              showWatchCredits
              eyebrow={current?.kind === "movie" ? "Next movie" : "Next episode"}
            />

            {/* EPG drawer — code-split until user opens schedule */}
            <AnimatePresence>
              {showEpg && isLive && (
                <PlayerEpgDrawer
                  show={showEpg}
                  loading={epgScheduleLoading}
                  rows={epgDrawerRows}
                  clockMs={clockMs}
                  onClose={() => setShowEpg(false)}
                />
              )}
            </AnimatePresence>

            {catalogProviderPlayback ? (
              <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[26] flex justify-center sm:bottom-6">
                <PlayerProviderControls
                  key={providerPlaybackKey}
                  enabled={open}
                  serverTotal={current?.catalogProviderServers?.length ?? 0}
                  registerDispatch={(dispatch) => {
                    providerPlaybackDispatchRef.current = dispatch;
                  }}
                />
              </div>
            ) : null}

            {/* Bottom controls */}
            <AnimatePresence>
              {showControls && !isEmbedVod && (
                <motion.div
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: 10 }}
                  data-player-controls=""
                  onKeyDown={swallowRemoteActivateKeys}
                  onPointerDown={swallowControlPointer}
                  onClick={swallowControlPointer}
                  className="absolute bottom-0 inset-x-0 z-[8] overflow-visible p-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:p-5 sm:pb-5 bg-gradient-to-t from-black/85 to-transparent"
                >
                  {(tvBrowser || silkLikeClient) && (
                    <TvPlayerRemoteHints
                      flipWithArrowKeys={flipWithArrowKeys}
                      flipIsEpisodeList={playlist?.kind === "series"}
                      isLive={isLive}
                    />
                  )}
                  {/* Seek bar — always for VOD so a late duration probe cannot hide it. */}
                  {!isLive && (
                    <PlayerSeekBar
                      duration={effectiveVodDuration}
                      time={time}
                      progress={progress}
                      bufferedProgress={bufferedProgress}
                      playbackUrl={activePlaybackUrl}
                      poster={posterSrc}
                      cueMarks={[
                        ...(vodCues.introEndSec != null
                          ? [{ atSec: vodCues.introEndSec, label: "Intro" }]
                          : []),
                        ...(vodCues.creditsExact && vodCues.creditsStartSec != null
                          ? [
                              {
                                atSec: vodCues.creditsStartSec,
                                label: "Credits",
                              },
                            ]
                          : []),
                      ]}
                      onScrubStart={onScrubStart}
                      onScrubPreview={onScrubPreview}
                      onSeekCommit={onSeekCommit}
                      onScrubCancel={onScrubCancel}
                    />
                  )}

                  <div className="flex items-center gap-1.5 sm:gap-2 text-white">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        togglePlay();
                      }}
                      aria-label={isPlaying ? "Pause" : "Play"}
                      className="size-10 grid place-items-center rounded-xl bg-white/10 hover:bg-white/20 transition-colors"
                    >
                      {isPlaying ? (
                        <Pause className="size-5 fill-white" />
                      ) : (
                        <Play className="size-5 fill-white" />
                      )}
                    </button>

                    {!isLive && (
                      <>
                        <button
                          type="button"
                          onClick={() => seek(-10)}
                          aria-label="Back 10 seconds"
                          className="grid size-9 place-items-center rounded-lg hover:bg-white/10"
                        >
                          <RotateCcw className="size-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => seek(10)}
                          aria-label="Forward 10 seconds"
                          className="grid size-9 place-items-center rounded-lg hover:bg-white/10"
                        >
                          <RotateCw className="size-4" />
                        </button>
                      </>
                    )}

                    <div className="flex items-center gap-2 ml-1 group/vol">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setMute(!shownMuted);
                        }}
                        aria-label={shownMuted ? "Unmute" : "Mute"}
                        className="size-9 grid place-items-center rounded-lg hover:bg-white/10 touch-manipulation"
                      >
                        {shownMuted ? (
                          <VolumeX className="size-4" />
                        ) : (
                          <Volume2 className="size-4" />
                        )}
                      </button>
                      <input
                        type="range"
                        min={0}
                        max={1}
                        step={0.01}
                        value={muted ? 0 : volume}
                        onChange={(e) => setVol(parseFloat(e.target.value))}
                        aria-label="Volume"
                        className="hidden sm:block w-0 group-hover/vol:w-24 transition-all duration-200 appearance-none h-1 rounded-full bg-white/15
                                   [&::-webkit-slider-thumb]:appearance-none
                                   [&::-webkit-slider-thumb]:size-3
                                   [&::-webkit-slider-thumb]:rounded-full
                                   [&::-webkit-slider-thumb]:bg-white
                                   accent-white"
                      />
                    </div>

                    <div className="ml-2 text-xs tabular-nums text-white/80">
                      {isLive ? (
                        <span className="inline-flex items-center gap-1.5">
                          <span className="size-1.5 rounded-full bg-red-500 animate-pulse" />
                          LIVE
                        </span>
                      ) : effectiveVodDuration > 0 ? (
                        `${formatTime(time)} / ${formatTime(effectiveVodDuration)}`
                      ) : (
                        formatTime(time)
                      )}
                    </div>

                    <div className="ml-auto flex items-center gap-1.5">
                      {/* EPG button (live only) */}
                      {isLive && (
                        <button
                          onClick={() => setShowEpg((s) => !s)}
                          aria-label="Schedule"
                          className={cn(
                            "size-9 grid place-items-center rounded-lg hover:bg-white/10",
                            tvBrowser && "hidden",
                            showEpg && "bg-white/15"
                          )}
                        >
                          <CalendarClock className="size-4" />
                        </button>
                      )}

                      <PlayerControlMenus
                          isLive={isLive}
                          hasSubtitles={subtitles.length > 0}
                          showSubs={showSubs}
                          setShowSubs={setShowSubs}
                          showAudio={showAudio}
                          setShowAudio={setShowAudio}
                          showSettings={showSettings}
                          setShowSettings={setShowSettings}
                          showShare={showShare}
                          setShowShare={setShowShare}
                          subtitles={subtitles}
                          activeSubtitle={activeSubtitle}
                          onSwitchSubtitle={switchSubtitle}
                          audioTracks={audioTracks}
                          activeAudioTrack={activeAudioTrack}
                          onSwitchAudioTrack={switchAudioTrack}
                          playbackSpeed={playbackSpeed}
                          onSwitchPlaybackSpeed={switchPlaybackSpeed}
                          levels={levels}
                          currentLevel={currentLevel}
                          qualityLabel={qualityLabel}
                          onSwitchLevel={switchLevel}
                          castSenderState={castSenderState}
                          castMedia={castMedia}
                          castSessionConnected={castSessionConnected}
                          onCast={() => void cast()}
                          castActionMessage={castActionMessage}
                          airPlayAvailable={airPlayAvailable}
                          onAirPlay={showAirPlayPicker}
                          copied={copied}
                          onCopyTvSafeUrl={() => void copyTvSafeUrl()}
                          onCopyDirectUrl={() => void copyDirectUrl()}
                          tvSafeUrl={tvSafeUrl}
                          directUrl={directUrl}
                        />

                      <button
                        type="button"
                        onClick={togglePip}
                        disabled={!pipReady && !isPip}
                        aria-label="Picture in picture"
                        title={
                          pipReady || isPip
                            ? "Picture in picture"
                            : "Available once video has loaded"
                        }
                        className={cn(
                          "size-9 grid place-items-center rounded-lg hover:bg-white/10",
                          tvBrowser && "hidden",
                          isPip && "bg-white/10",
                          !pipReady && !isPip && "opacity-40 cursor-not-allowed"
                        )}
                      >
                        <PictureInPicture className="size-4" />
                      </button>

                      {isLive && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            reloadLiveStream();
                          }}
                          aria-label="Restart stream"
                          title="If playback freezes, reload the live buffer"
                          className="size-11 sm:size-9 grid lg:hidden place-items-center rounded-xl sm:rounded-lg hover:bg-white/10 min-h-[44px] min-w-[44px] text-white/90"
                        >
                          <RotateCcw className="size-4" />
                        </button>
                      )}

                      <button
                        ref={fullscreenIosBtnRef}
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          if (fullscreenTouchHandledRef.current) {
                            fullscreenTouchHandledRef.current = false;
                            return;
                          }
                          fullscreenGestureToggle();
                        }}
                        onKeyDown={(e) => {
                          if (isRemoteActivateKey(e.key)) e.stopPropagation();
                        }}
                        aria-label="Fullscreen"
                        aria-describedby={
                          isBraveOnAppleMobile() &&
                          !dismissBraveFullscreenBanner
                            ? "brave-ios-fullscreen-notice"
                            : undefined
                        }
                        title={
                          isBraveOnAppleMobile()
                            ? "Fullscreen (open in Safari on iPhone)"
                            : "Fullscreen"
                        }
                        className="size-11 sm:size-9 grid place-items-center rounded-xl sm:rounded-lg hover:bg-white/10 min-h-[44px] min-w-[44px] sm:min-h-0 sm:min-w-0"
                      >
                        {isFs ? (
                          <Minimize2 className="size-4" />
                        ) : (
                          <Maximize2 className="size-4" />
                        )}
                      </button>
                    </div>
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

          </motion.div>
        </PlayerBackdrop>
      )}
    </AnimatePresence>
  );
}
