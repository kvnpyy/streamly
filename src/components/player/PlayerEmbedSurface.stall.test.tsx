// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { PlayerEmbedSurface } from "@/components/player/PlayerEmbedSurface";
import { EMBED_STALL_TIMEOUT_MS } from "@/lib/stream-sources/embed-fallback";

vi.mock("@/hooks/use-streamly-admin", () => ({
  useStreamlyAdmin: () => ({ data: false }),
}));

const DIRECT = "https://embed-host.example/embed/movie/550";
const PROXY = "/api/sources/embed-proxy/tok/embed/movie/550";

describe("PlayerEmbedSurface stall flow", () => {
  beforeEach(() => {
    vi.useFakeTimers();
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
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it("remounts once then shows Retry and Try another source", () => {
    const onTryAnotherSource = vi.fn();
    const { container } = render(
      <PlayerEmbedSurface
        src={DIRECT}
        proxySrc={PROXY}
        onBack={() => {}}
        onFullscreen={() => {}}
        onTryAnotherSource={onTryAnotherSource}
      />
    );

    const iframe = container.querySelector("iframe");
    expect(iframe?.getAttribute("src")).toBe(PROXY);
    fireEvent.load(iframe!);

    act(() => {
      vi.advanceTimersByTime(EMBED_STALL_TIMEOUT_MS);
    });
    expect(screen.queryByRole("dialog")).toBeNull();

    const iframeAfterRetry = container.querySelector("iframe");
    fireEvent.load(iframeAfterRetry!);

    act(() => {
      vi.advanceTimersByTime(EMBED_STALL_TIMEOUT_MS);
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Open in new tab" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    expect(screen.queryByRole("dialog")).toBeNull();

    fireEvent.load(container.querySelector("iframe")!);
    act(() => {
      vi.advanceTimersByTime(EMBED_STALL_TIMEOUT_MS);
    });
    fireEvent.load(container.querySelector("iframe")!);
    act(() => {
      vi.advanceTimersByTime(EMBED_STALL_TIMEOUT_MS);
    });
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Try another source" }));
    expect(onTryAnotherSource).toHaveBeenCalledTimes(1);
  });
});