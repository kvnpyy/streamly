import { describe, expect, it, vi } from "vitest";
import { captureVodTimelineHoldForFallback } from "@/lib/player-playback-fallback";
import { usePlayer } from "@/store/player";

describe("playback fallback position", () => {
  it("captures playhead into timeline hold", () => {
    const hold = { current: null as null };
    const video = { currentTime: 42.5 } as HTMLVideoElement;
    captureVodTimelineHoldForFallback(video, hold, 3600);
    expect(hold.current).toEqual({
      absoluteTimeSec: 42.5,
      startOffsetSec: 0,
      durationSec: 3600,
    });
  });

  it("advances fallback queue once per failure", () => {
    usePlayer.getState().play({
      kind: "movie",
      id: 1,
      title: "A",
      url: "https://a",
      playbackFallbacks: [
        { url: "https://b", sourceLabel: "B" },
        { url: "https://c", sourceLabel: "C" },
      ],
    });
    expect(usePlayer.getState().current?.url).toBe("https://a");
    expect(usePlayer.getState().tryNextPlaybackFallback()).toBe(true);
    expect(usePlayer.getState().current?.url).toBe("https://b");
    expect(usePlayer.getState().tryNextPlaybackFallback()).toBe(true);
    expect(usePlayer.getState().current?.url).toBe("https://c");
    expect(usePlayer.getState().tryNextPlaybackFallback()).toBe(false);
  });
});