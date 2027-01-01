[... earlier output omitted: 3041 lines, 101240 characters dropped from the start ...]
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
              instantPlayerTransition || appleMobileWebKit
                ? false
                : { scale: 0.96, y: 20 }
            }
            animate={
              appleMobileWebKit ? { opacity: 1 } : { scale: 1, y: 0 }
            }
            exit={
              instantPlayerTransition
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
                sourceName={current.sourceLabel}
                muted={muted}
                autoplay
                onBack={requestClose}
                onFullscreen={fullscreenGestureToggle}
                onPlaybackFailed={() => {
                  if (embedFallbackEnabled) tryNextPlaybackFallback();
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
