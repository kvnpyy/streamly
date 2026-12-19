import {
  buildFaqPageJsonLd,
  buildWebApplicationJsonLd,
  type ProductFaqItem,
} from "@/lib/seo-product-shared";
import { SITE_NAME } from "@/lib/site-brand";
import type { LandingFeature } from "@/lib/seo-landing";

export const M3U_SEO_TITLE = "M3U Player Online — Free M3U8 Web Player in Your Browser";

export const M3U_SEO_DESCRIPTION =
  "Free M3U and M3U8 web player online. Paste your playlist URL to watch live channels in Chrome, Safari, Firefox, or Edge — HLS and TS streams, search, and EPG when your playlist supports it. No download.";

export const M3U_SEO_KEYWORDS = [
  "M3U player online",
  "m3u web player",
  "m3u8 online player",
  "m3u player browser",
  "browser m3u player",
  "free m3u web player",
  "M3U8 web player",
  "IPTV M3U online",
  "Streamly",
] as const;

export const M3U_H1_KEYWORD = "M3U Player Online";

export const M3U_H1_BEFORE = "Free ";

export const M3U_H1_AFTER = " — M3U8 Web Player";

export const M3U_HERO_KICKER = "Playlist URL in, TV in the browser";

export const M3U_HERO_TAGLINE =
  "Watch M3U and M3U8 playlists online with channel search and guide support.";

export const M3U_HERO_LEAD =
  "Paste an M3U or M3U8 link from your provider and stream in the browser — on MacBook, Windows, Linux, phone, or smart TV. Streamly handles HLS (.m3u8) and many MPEG-TS entries so you are not stuck installing yet another IPTV app.";

export const M3U_TRUST_CHIPS = [
  "M3U & M3U8 URLs",
  "HLS / TS playback",
  "Channel search",
  "EPG when available",
  "No install",
] as const;

export const M3U_FEATURES: readonly LandingFeature[] = [
  {
    title: "M3U & M3U8 URL playback",
    body: "Load standard IPTV playlists by URL. Streamly fetches the list and plays compatible streams in-page.",
    icon: "link",
    wide: true,
  },
  {
    title: "HLS and TS in the browser",
    body: "Modern browsers get smooth HLS via adaptive streaming. Many .ts-style entries are transcoded for web playback when needed.",
    icon: "tv",
  },
  {
    title: "Channel search",
    body: "Large playlists stay usable — find channels by name instead of scrolling hundreds of rows blind.",
    icon: "monitor",
  },
  {
    title: "Program guide support",
    body: "When your playlist or provider exposes EPG metadata, you can see what's on without leaving the player.",
    icon: "film",
  },
  {
    title: "Works everywhere you browse",
    body: "Same free M3U web player on desktop, tablet, and TV browsers. No per-device APK or sideload dance.",
    icon: "devices",
  },
  {
    title: "Private to your playlist",
    body: "Your M3U URL is stored locally for your session. Streamly does not sell playlists or rebroadcast channels.",
    icon: "shield",
  },
];

export const M3U_STEPS = [
  {
    step: "1",
    title: "Open Streamly",
    body: "Visit iptvwebplayer.org and choose the M3U tab on sign-in (or tap Open player below).",
  },
  {
    step: "2",
    title: "Paste playlist URL",
    body: "Add your provider's M3U or M3U8 link. Streamly loads channels and artwork when the list includes it.",
  },
  {
    step: "3",
    title: "Pick a channel",
    body: "Search or browse, then press play. Streams run in your browser with no download required.",
  },
] as const;

export const M3U_FAQ: readonly ProductFaqItem[] = [
  {
    question: "What is an M3U player online?",
    answer:
      "It is a web app that reads an M3U or M3U8 playlist URL and plays the listed IPTV channels in your browser. You do not install a native app — you paste the link your provider gave you and watch from a tab.",
  },
  {
    question: "Does Streamly support M3U8 (HLS)?",
    answer:
      "Yes. HLS playlists and .m3u8 entry points are the smoothest path in modern browsers. Many MPEG-TS style URLs are also adapted for web playback through Streamly's stream proxy.",
  },
  {
    question: "Can I use a free M3U web player without signing up?",
    answer:
      `You can open ${SITE_NAME} and connect an M3U URL without buying anything from us. Optional accounts help sync favorites across devices; the player itself is free.`,
  },
  {
    question: "Will my M3U playlist work on MacBook or smart TV?",
    answer:
      "If the streams in your playlist play in a desktop browser (Chrome, Safari, Firefox, Edge), they generally work on MacBook, Windows, and Linux. Samsung and LG TV browsers can open the same site — use the TV-friendly layout on a big screen.",
  },
  {
    question: "Where is my M3U URL stored?",
    answer:
      "Playlist URLs and provider logins are kept on your device (and optionally in your Streamly account if you use one). We do not publish or resell your playlist. Streams may route through our proxy only so the browser can play them.",
  },
];

export function buildM3uLandingJsonLd() {
  return [
    buildWebApplicationJsonLd({
      path: "/m3u-player",
      name: `${SITE_NAME} — ${M3U_H1_KEYWORD}`,
      alternateName: ["M3U web player", "M3U8 online player", "browser M3U player"],
      description: M3U_SEO_DESCRIPTION,
      featureList: M3U_FEATURES.map((f) => f.title).join(", "),
    }),
    buildFaqPageJsonLd(M3U_FAQ),
  ];
}