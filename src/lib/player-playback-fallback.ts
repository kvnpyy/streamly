import type { RefObject } from "react";
import type { VodTimelineHold } from "@/lib/player-vod-resume";
import { useToast } from "@/store/toast";
import { usePlayer, type PlayerPlaybackFallback } from "@/store/player";

export function captureVodTimelineHoldForFallback(
  video: HTMLVideoElement | null,
  vodTimelineHoldRef: RefObject<VodTimelineHold | null>,
  durationHintSec?: number
): void {
  if (!video || !Number.isFinite(video.currentTime)) return;
  const seconds = Math.max(0, video.currentTime);
  if (seconds < 0.5) return;
  vodTimelineHoldRef.current = {
    absoluteTimeSec: seconds,
    startOffsetSec: 0,
    durationSec: durationHintSec,
  };
}

export function catalogProviderQueue(current: {
  catalogProviderServers?: PlayerPlaybackFallback[];
  catalogProviderIndex?: number;
} | null): { total: number; index: number } {
  const total = current?.catalogProviderServers?.length ?? 0;
  const index = (current?.catalogProviderIndex ?? 0) + 1;
  return { total, index };
}

export function advancePlaybackFallbackWithToast(input: {
  video?: HTMLVideoElement | null;
  vodTimelineHoldRef?: RefObject<VodTimelineHold | null>;
  durationHintSec?: number;
  sourceIndex?: number;
}): boolean {
  if (input.video && input.vodTimelineHoldRef) {
    captureVodTimelineHoldForFallback(
      input.video,
      input.vodTimelineHoldRef,
      input.durationHintSec
    );
  }
  const before = usePlayer.getState().current;
  const advanced = usePlayer.getState().tryNextPlaybackFallback();
  if (advanced) {
    const after = usePlayer.getState().current;
    const fromQueue = catalogProviderQueue(after);
    const index =
      input.sourceIndex ??
      (fromQueue.total > 0
        ? fromQueue.index
        : 1 +
          (before?.playbackFallbacks?.length ?? 0) -
          (after?.playbackFallbacks?.length ?? 0));
    useToast.getState().show(`Trying source ${index}…`);
  }
  return advanced;
}

/** Shared catalog-provider advance for native probe, hls.js fatals, and stalls. */
export function tryAdvanceCatalogProviderPlayback(input: {
  video?: HTMLVideoElement | null;
  vodTimelineHoldRef?: RefObject<VodTimelineHold | null>;
  durationHintSec?: number;
}): boolean {
  return advancePlaybackFallbackWithToast(input);
}