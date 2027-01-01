import {
  STREAM_SILK_HEADER,
  STREAM_TV_HEADER,
} from "@/lib/tv-user-agent";

export type HomeRouteSurface =
  | "desktop-home"
  | "tv-main-hub"
  | "tv-sources-home";

export function readTvLivingRoomFromHeaderGetter(
  getHeader: (name: string) => string | null
): boolean {
  return (
    getHeader(STREAM_TV_HEADER) === "1" ||
    getHeader(STREAM_SILK_HEADER) === "1"
  );
}

export function resolveHomeRouteSurface(input: {
  tvLivingRoom: boolean;
  sourcesHomeActive: boolean;
  hasSessionCreds: boolean;
}): HomeRouteSurface {
  if (!input.tvLivingRoom) return "desktop-home";
  if (input.sourcesHomeActive && input.hasSessionCreds) {
    return "tv-sources-home";
  }
  return "tv-main-hub";
}

export const LEGACY_HOME_HTML_MARKERS = [
  "Your library",
  "tv-main-hub",
  "Pick what to watch",
  "Loading your shortcuts",
] as const;

export const SOURCES_HOME_HTML_MARKERS = [
  'data-home-section="trending-movies"',
  'data-home-section="top-10"',
] as const;

export function assertTvSourcesHomeServerHtml(html: string): void {
  for (const marker of SOURCES_HOME_HTML_MARKERS) {
    if (!html.includes(marker)) {
      throw new Error(`Expected Sources home marker missing: ${marker}`);
    }
  }
  for (const marker of LEGACY_HOME_HTML_MARKERS) {
    if (html.includes(marker)) {
      throw new Error(`Unexpected legacy home marker in HTML: ${marker}`);
    }
  }
}