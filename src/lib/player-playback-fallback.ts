import type { RefObject } from "react";
import type { VodTimelineHold } from "@/lib/player-vod-resume";
import { useToast } from "@/store/toast";
import { usePlayer } from "@/store/player";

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
    const total = 1 + (before?.playbackFallbacks?.length ?? 0);
    const index =
      input.sourceIndex ??
      total - (after?.playbackFallbacks?.length ?? 0);
    useToast.getState().show(`Trying source ${index}…`);
  }
  return advanced;
}