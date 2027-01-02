// @vitest-environment happy-dom
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerEmbedSurface } from "@/components/player/PlayerEmbedSurface";
import { markEmbedSourceChallenged } from "@/lib/stream-sources/embed-challenged-storage";
import { createEmbedProxyToken } from "@/lib/stream-sources/embed-proxy";

vi.mock("@/hooks/use-streamly-admin", () => ({
  useStreamlyAdmin: () => ({ data: false }),
}));

vi.mock("@/components/TvBrowserProvider", () => ({
  useNativeTvUa: () => false,
}));

const DIRECT = "https://embed-host.example/embed/movie/550";
const TOKEN = createEmbedProxyToken({
  userId: "u1",
  sourceId: "src-challenged",
  directUrl: DIRECT,
});
const PROXY = `/api/sources/embed-proxy/${TOKEN}/embed/movie/550`;

describe("PlayerEmbedSurface challenged sources", () => {
  beforeEach(() => {
    class Io {
      private readonly cb: IntersectionObserverCallback;
      constructor(cb: IntersectionObserverCallback) {
        this.cb = cb;
      }
      observe() {
        this.cb([{ isIntersecting: true } as IntersectionObserverEntry], this as never);
      }
      disconnect() {}
      unobserve() {}
      takeRecords() {
        return [];
      }
      readonly root = null;
      readonly rootMargin = "";
      readonly thresholds = [0];
    }
    vi.stubGlobal("IntersectionObserver", Io);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    try {
      window.localStorage.clear();
    } catch {
      /* ignore */
    }
  });

  it("renders the new-tab panel without an iframe on repeat play", () => {
    markEmbedSourceChallenged("src-challenged");

    const { container } = render(
      <PlayerEmbedSurface
        src={DIRECT}
        proxySrc={PROXY}
        onBack={() => {}}
        onFullscreen={() => {}}
      />
    );

    expect(container.querySelector("iframe")).toBeNull();
    expect(container.querySelector("[data-embed-new-tab-panel]")).toBeTruthy();
    expect(
      container.querySelector("[data-embed-new-tab-play]")
    ).toBeTruthy();
  });

});