import { describe, expect, it } from "vitest";
import { EMBED_CHALLENGED_MESSAGE_TYPE, parseEmbedChallengedMessage } from "./embed-events";
import {
  computeEmbedHandoffPanelDelayMs,
  resolveEmbedPlaybackMode,
  shouldAttemptEmbedProxyRequest,
  tryEmbedProxyChallengedHandoff,
} from "./embed-fallback";

describe("embed challenged handoff client flow", () => {
  it("parses the challenged postMessage payload strictly", () => {
    expect(
      parseEmbedChallengedMessage({
        type: EMBED_CHALLENGED_MESSAGE_TYPE,
        sourceId: "src-1",
      })
    ).toEqual({ sourceId: "src-1" });
    expect(
      parseEmbedChallengedMessage({
        type: EMBED_CHALLENGED_MESSAGE_TYPE,
        sourceId: 'bad"\n',
      })
    ).toBeNull();
  });

  it("measures proxy response to panel delay", () => {
    const delay = computeEmbedHandoffPanelDelayMs(1_000, 1_048);
    expect(delay).toBe(48);
  });

  it("accepts a trusted handoff postMessage and reports delay", () => {
    const frame = {};
    const origin = "https://embed.iptvwebplayer.org";
    const result = tryEmbedProxyChallengedHandoff({
      event: {
        origin,
        source: frame,
        data: { type: EMBED_CHALLENGED_MESSAGE_TYPE, sourceId: "src-1" },
      },
      proxyOrigin: origin,
      frameWindow: frame,
      expectedSourceId: "src-1",
      proxyRespondedAtMs: 10_000,
      nowMs: 10_041,
    });
    expect(result).toEqual({ delayMs: 41 });
  });

  it("skips proxy on a later play when the source is flagged challenged", () => {
    expect(
      resolveEmbedPlaybackMode({
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "default",
        sourceChallenged: true,
      })
    ).toBe("new-tab-panel");
    expect(
      shouldAttemptEmbedProxyRequest({
        proxySrc: "/api/sources/embed-proxy/tok/embed/movie/550",
        activeVariant: "default",
        sourceChallenged: true,
      })
    ).toBe(false);
  });
});