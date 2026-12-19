import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const detectTvBrowser = vi.fn(() => false);

vi.mock("@/lib/tv-browser", () => ({
  detectTvBrowser: () => detectTvBrowser(),
}));

import {
  liveStreamManifestPrefetchEnabled,
  prefetchLiveStreamManifest,
} from "./live-stream-prefetch";

describe("live-stream-prefetch", () => {
  beforeEach(() => {
    detectTvBrowser.mockReturnValue(false);
    vi.stubGlobal("window", {
      setTimeout: (fn: () => void) => {
        fn();
        return 0;
      },
      clearTimeout: () => {},
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    detectTvBrowser.mockReturnValue(false);
  });

  it("disables HEAD preloads on TV browsers", () => {
    detectTvBrowser.mockReturnValue(true);
    expect(liveStreamManifestPrefetchEnabled()).toBe(false);

    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    prefetchLiveStreamManifest(
      "/api/stream?u=http%3A%2F%2Fpanel.example%2Flive.m3u8&type=hls"
    );
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("issues a same-origin HEAD warmup on desktop", async () => {
    const fetchMock = vi.fn().mockResolvedValue(new Response(null, { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);

    prefetchLiveStreamManifest(
      "/api/stream?u=http%3A%2F%2Fpanel-desktop.example%2Flive.m3u8&type=hls&compat=mse"
    );

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toContain("/api/stream");
    expect(url).toContain("compat=mse");
    expect(init.method).toBe("HEAD");
    expect(init.credentials).toBe("same-origin");
  });
});