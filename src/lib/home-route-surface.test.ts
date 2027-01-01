import { describe, expect, it } from "vitest";
import {
  assertTvSourcesHomeServerHtml,
  readTvLivingRoomFromHeaderGetter,
  resolveHomeRouteSurface,
} from "@/lib/home-route-surface";
import {
  STREAM_SILK_HEADER,
  STREAM_TV_HEADER,
} from "@/lib/tv-user-agent";

describe("home route surface", () => {
  it("reads TV living room from middleware headers", () => {
    const tv = readTvLivingRoomFromHeaderGetter((name) =>
      name === STREAM_TV_HEADER ? "1" : null
    );
    expect(tv).toBe(true);
    const silk = readTvLivingRoomFromHeaderGetter((name) =>
      name === STREAM_SILK_HEADER ? "1" : null
    );
    expect(silk).toBe(true);
  });

  it("routes Tizen Sources users to tv-sources-home", () => {
    expect(
      resolveHomeRouteSurface({
        tvLivingRoom: true,
        sourcesHomeActive: true,
        hasSessionCreds: true,
      })
    ).toBe("tv-sources-home");
  });

  it("routes TV IPTV users to tv-main-hub", () => {
    expect(
      resolveHomeRouteSurface({
        tvLivingRoom: true,
        sourcesHomeActive: false,
        hasSessionCreds: true,
      })
    ).toBe("tv-main-hub");
  });

  it("routes desktop Sources users to sources-home", () => {
    expect(
      resolveHomeRouteSurface({
        tvLivingRoom: false,
        sourcesHomeActive: true,
        hasSessionCreds: true,
      })
    ).toBe("sources-home");
  });
});

describe("assertTvSourcesHomeServerHtml", () => {
  it("accepts redesign markers and rejects legacy shell text", () => {
    expect(() =>
      assertTvSourcesHomeServerHtml(
        '<section data-home-section="trending-movies"></section><section data-home-section="top-10"></section>'
      )
    ).not.toThrow();
    expect(() =>
      assertTvSourcesHomeServerHtml(
        '<section data-home-section="trending-movies"></section><section data-home-section="top-10">Your library</section>'
      )
    ).toThrow(/legacy/i);
  });
});