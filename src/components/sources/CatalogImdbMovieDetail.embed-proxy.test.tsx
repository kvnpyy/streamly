// @vitest-environment happy-dom
import type { ReactNode } from "react";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { PlayerEmbedSurface } from "@/components/player/PlayerEmbedSurface";
import { CatalogImdbMovieDetail } from "@/components/sources/CatalogImdbMovieDetail";

const playSpy = vi.fn();
const PROXY = "/api/sources/embed-proxy/tok/embed/movie/550";

vi.mock("@/hooks/use-streamly-admin", () => ({
  useStreamlyAdmin: () => ({ data: false }),
}));

vi.mock("@/store/auth", () => ({
  useAuth: (sel: (s: { creds: null }) => unknown) => sel({ creds: null }),
}));

vi.mock("@/store/preferences", () => ({
  usePrefs: () => ({
    isFavorite: () => false,
    toggleFavorite: () => {},
  }),
}));

vi.mock("@/hooks/use-stream-sources-access", () => ({
  useSourcesAccessState: () => ({
    ready: true,
    canUseSources: true,
    iptvFallbackEnabled: false,
    sourcesMode: true,
  }),
}));

vi.mock("@/hooks/use-vod-catalog-metadata", () => ({
  useVodCatalogMetadata: () => ({
    isLoading: false,
    data: {
      matched: true,
      kind: "movie",
      imdbId: "tt0137523",
      tmdbId: "550",
      name: "Fixture",
      year: "1999",
      poster: null,
    },
  }),
}));

vi.mock("@/lib/stream-source-playback-client", () => ({
  resolveCatalogStreamPlayback: vi.fn(async () => ({
    ok: true,
    source: {
      url: "https://embed-host.example/embed/movie/550",
      sourceLabel: "Test source",
      embedPlayback: true,
      embedProxyUrl: PROXY,
      playbackFallbacks: [],
    },
  })),
}));

vi.mock("@/store/player", () => ({
  usePlayer: () => ({ play: playSpy }),
}));

vi.mock("@/lib/catalog-sources-playback-recent", () => ({
  recordCatalogSourcesPlayback: () => {},
}));

vi.mock("@/components/sources/CatalogImdbDetailLayout", () => ({
  CatalogImdbDetailLayout: ({ playAction }: { playAction: ReactNode }) => (
    <main>{playAction}</main>
  ),
}));

describe("CatalogImdbMovieDetail embed proxy", () => {
  afterEach(() => {
    cleanup();
    playSpy.mockClear();
  });

  it("passes embedProxyUrl into the player and renders a proxied iframe", async () => {
    render(<CatalogImdbMovieDetail imdbId="tt0137523" />);
    fireEvent.click(screen.getByRole("button", { name: /^play$/i }));

    await waitFor(() => {
      expect(playSpy).toHaveBeenCalledTimes(1);
    });
    expect(playSpy.mock.calls[0]?.[0]?.embedProxyUrl).toBe(PROXY);

    cleanup();
    class Io {
      constructor(cb: (entries: { isIntersecting: boolean }[]) => void) {
        cb([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    }
    vi.stubGlobal("IntersectionObserver", Io as never);
    render(
      <PlayerEmbedSurface
        src="https://embed-host.example/embed/movie/550"
        proxySrc={playSpy.mock.calls[0][0].embedProxyUrl}
        onBack={() => {}}
        onFullscreen={() => {}}
      />
    );
    expect(document.querySelector("iframe")?.getAttribute("src")).toBe(PROXY);
    vi.unstubAllGlobals();
  });
});