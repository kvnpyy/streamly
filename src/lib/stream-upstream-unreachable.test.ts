import { readFileSync } from "node:fs";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  clearUpstreamUnreachable,
  liveUnreachableShouldSurface,
  markUpstreamUnreachable,
  resetUpstreamUnreachableForTests,
  responseSaysUpstreamUnreachable,
  shouldMarkUpstreamUnreachableOnFetchError,
  shouldRetryUpstreamFetch,
  STREAM_UPSTREAM_STATE_HEADER,
  STREAM_UPSTREAM_UNREACHABLE,
  upstreamRecentlyUnreachable,
} from "./stream-upstream-unreachable";

const HLS_JS_DESKTOP_LIVE_TIMEOUT_MS = 25_000;
const UNDICI_CONNECT_TIMEOUT_MS = 10_000;

describe("upstream unreachable memory", () => {
  afterEach(() => resetUpstreamUnreachableForTests());

  it("remembers a dead host per viewer for a minute", () => {
    markUpstreamUnreachable("185.0.0.1", "viewer-a", 1_000);
    expect(upstreamRecentlyUnreachable("185.0.0.1", "viewer-a", 2_000)).toBe(true);
    expect(upstreamRecentlyUnreachable("185.0.0.1", "viewer-b", 2_000)).toBe(false);
    expect(upstreamRecentlyUnreachable("185.0.0.1", "viewer-a", 61_001)).toBe(false);
  });

  it("forgets the host once a fetch succeeds", () => {
    markUpstreamUnreachable("Host.Example", "v", 0);
    clearUpstreamUnreachable("host.example", "v");
    expect(upstreamRecentlyUnreachable("host.example", "v", 1)).toBe(false);
  });
});

describe("upstream unreachable marking policy", () => {
  it("skips cooldown for speculative HEAD preloads", () => {
    expect(
      shouldMarkUpstreamUnreachableOnFetchError({
        isHead: true,
        signalAborted: false,
      })
    ).toBe(false);
    expect(
      shouldMarkUpstreamUnreachableOnFetchError({
        isHead: false,
        signalAborted: false,
      })
    ).toBe(true);
    expect(
      shouldMarkUpstreamUnreachableOnFetchError({
        isHead: false,
        signalAborted: true,
      })
    ).toBe(false);
  });
});

describe("upstream retry budget", () => {
  it("answers before hls.js gives up on a host that never accepts the connection", () => {
    let elapsed = 0;
    let attempts = 0;
    for (;;) {
      attempts += 1;
      elapsed += UNDICI_CONNECT_TIMEOUT_MS;
      if (!shouldRetryUpstreamFetch(elapsed)) break;
      elapsed += 220 * attempts;
    }
    expect(attempts).toBe(2);
    expect(elapsed).toBeLessThan(HLS_JS_DESKTOP_LIVE_TIMEOUT_MS);
  });

  it("still retries fast socket resets", () => {
    expect(shouldRetryUpstreamFetch(300)).toBe(true);
  });
});

describe("live unreachable surfacing", () => {
  it("needs the marker header on a 502", () => {
    expect(responseSaysUpstreamUnreachable(502, STREAM_UPSTREAM_UNREACHABLE)).toBe(true);
    expect(responseSaysUpstreamUnreachable(502, null)).toBe(false);
    expect(responseSaysUpstreamUnreachable(200, STREAM_UPSTREAM_UNREACHABLE)).toBe(false);
  });

  it("surfaces sooner before the first frame than mid-play", () => {
    expect(liveUnreachableShouldSurface({ consecutive: 1, startedPlaying: false })).toBe(false);
    expect(liveUnreachableShouldSurface({ consecutive: 2, startedPlaying: false })).toBe(true);
    expect(liveUnreachableShouldSurface({ consecutive: 3, startedPlaying: true })).toBe(false);
    expect(liveUnreachableShouldSurface({ consecutive: 4, startedPlaying: true })).toBe(true);
  });
});

describe("stream proxy wiring", () => {
  const route = readFileSync(
    path.join(process.cwd(), "src/app/api/stream/route.ts"),
    "utf8"
  );
  const pipeline = readFileSync(
    path.join(process.cwd(), "src/hooks/player/use-player-playback-pipeline.ts"),
    "utf8"
  );

  it("labels upstream connect failures so the player can explain them", () => {
    expect(route).toContain("STREAM_UPSTREAM_STATE_HEADER");
    expect(route).toContain("markUpstreamUnreachable(");
    expect(route).toContain("upstreamRecentlyUnreachable(");
    expect(route).toContain("shouldRetryUpstreamFetch(");
    expect(route).toContain("shouldMarkUpstreamUnreachableOnFetchError(");
    expect(route).toContain("upstreamFetchMethod(");
  });

  it("player reads the label instead of spinning forever", () => {
    expect(pipeline).toContain("responseSaysUpstreamUnreachable(");
    expect(pipeline).toContain("LIVE_UPSTREAM_UNREACHABLE_MESSAGE");
    expect(STREAM_UPSTREAM_STATE_HEADER).toBe("x-stream-upstream");
  });
});
