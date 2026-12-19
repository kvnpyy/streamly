export type LandingScreenshot = {
  readonly src: string;
  readonly width: number;
  readonly height: number;
  readonly alt: string;
};

export const LANDING_SHOTS = {
  liveTvEpg: {
    src: "/images/landing/live-tv-epg.webp",
    width: 1400,
    height: 781,
    alt: "Streamly live TV with Trending on TV rows, category channel lists, and now playing",
  },
  moviesVod: {
    src: "/images/landing/movies-vod.webp",
    width: 1400,
    height: 781,
    alt: "Streamly movies and VOD library with poster rows, ratings, and genre filters",
  },
  m3uPlayer: {
    src: "/images/landing/m3u-search-player.webp",
    width: 1400,
    height: 791,
    alt: "Streamly in-browser live player with channel switcher, Auto quality, and picture-in-picture",
  },
  tvMode: {
    src: "/images/landing/tv-mode.webp",
    width: 1400,
    height: 781,
    alt: "Streamly Comfort TV layout with remote-friendly focus ring and large channel tiles",
  },
} as const satisfies Record<string, LandingScreenshot>;

export const DEMO_STREAM_ATTRIBUTION =
  "Demo stream preview · Blender Open Movies (CC BY)";

export const LIVE_TV_SCREENSHOT_CAPTION =
  "Live TV — Trending on TV & category channels";

export const LANDING_SHOWCASE_ITEMS = [
  {
    shot: LANDING_SHOTS.liveTvEpg,
    frame: "browser" as const,
    caption: LIVE_TV_SCREENSHOT_CAPTION,
  },
  {
    shot: LANDING_SHOTS.moviesVod,
    frame: "browser" as const,
    caption: "Movies & VOD with posters and filters",
  },
  {
    shot: LANDING_SHOTS.m3uPlayer,
    frame: "browser" as const,
    caption: "In-browser playback — PiP & channel switcher",
    attribution: DEMO_STREAM_ATTRIBUTION,
  },
  {
    shot: LANDING_SHOTS.tvMode,
    frame: "tv" as const,
    caption: "Smart TV mode — big tiles, remote-friendly focus",
  },
] as const;