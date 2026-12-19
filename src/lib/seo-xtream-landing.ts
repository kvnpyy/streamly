import {
  buildFaqPageJsonLd,
  buildWebApplicationJsonLd,
  type ProductFaqItem,
} from "@/lib/seo-product-shared";
import { SITE_NAME } from "@/lib/site-brand";
import type { LandingFeature } from "@/lib/seo-landing";

export const XTREAM_SEO_TITLE = "Xtream Codes Web Player — Online Xtream IPTV in Your Browser";

export const XTREAM_SEO_DESCRIPTION =
  "Free Xtream Codes web player with no install. Sign in with server URL, username, and password to stream live TV, movies, series, and EPG in Chrome, Safari, or your TV browser.";

export const XTREAM_SEO_KEYWORDS = [
  "Xtream Codes web player",
  "xtream web player",
  "online xtream player",
  "xtream iptv online player",
  "xtream codes player online",
  "xtream player browser",
  "Xtream IPTV web",
  "Streamly",
] as const;

export const XTREAM_H1_KEYWORD = "Xtream Codes Web Player";

export const XTREAM_H1_BEFORE = "Streamly — ";

export const XTREAM_H1_AFTER = " in the Browser";

export const XTREAM_HERO_KICKER = "Your panel, one tab";

export const XTREAM_HERO_TAGLINE =
  "Online Xtream player with live TV, VOD, series, and EPG. No APK.";

export const XTREAM_HERO_LEAD =
  "Use the Xtream login your provider already gave you. Streamly talks to your panel like a native app, except everything runs in a web browser — MacBook, Windows, phone, or Samsung/LG smart TV. Free to use; you keep your own subscription.";

export const XTREAM_TRUST_CHIPS = [
  "Live TV + EPG",
  "Movies & series",
  "Xtream API",
  "No install",
  "100% free player",
] as const;

export const XTREAM_FEATURES: readonly LandingFeature[] = [
  {
    title: "Full live TV grid",
    body: "Browse categories from your Xtream panel with channel logos and a proper grid — not a random text list.",
    icon: "tv",
    wide: true,
  },
  {
    title: "Movies & series (VOD)",
    body: "When your provider exposes VOD, you get posters, categories, and resume-friendly playback in the browser.",
    icon: "film",
  },
  {
    title: "Electronic program guide",
    body: "See what's on now and what's next when your panel sends EPG data. Handy for sports and prime time.",
    icon: "monitor",
  },
  {
    title: "Instant browser playback",
    body: "HLS and compatible streams start in-page. No sideloading, no unknown APK sources — just your panel credentials.",
    icon: "link",
  },
  {
    title: "Every screen, same URL",
    body: "Bookmark iptvwebplayer.org on desktop and TV. Remote-friendly layout when you open it on a big screen.",
    icon: "devices",
  },
  {
    title: "Credentials stay yours",
    body: "Streamly does not resell Xtream panels. Your server, username, and password are used only to reach your provider.",
    icon: "shield",
  },
];

export const XTREAM_STEPS = [
  {
    step: "1",
    title: "Open Streamly",
    body: "Go to iptvwebplayer.org and choose Xtream sign-in (or open this page and tap Open player).",
  },
  {
    step: "2",
    title: "Enter panel details",
    body: "Paste server URL, username, and password from your provider. We verify the panel and load your catalog.",
  },
  {
    step: "3",
    title: "Watch live or on-demand",
    body: "Pick a channel, movie, or series episode. Playback runs in your browser with no extra app install.",
  },
] as const;

export const XTREAM_FAQ: readonly ProductFaqItem[] = [
  {
    question: "What is an Xtream Codes web player?",
    answer:
      "It is a website that connects to your Xtream IPTV panel and plays streams in the browser. You use the server URL, username, and password from your provider — the same details as their app — without installing software on each device.",
  },
  {
    question: "Does Streamly include an Xtream subscription?",
    answer:
      "No. Streamly is a free player only. You need an active subscription with your own IPTV provider. We do not sell lines, panels, or channel packages.",
  },
  {
    question: "Which Xtream features work in Streamly?",
    answer:
      "Live TV categories, EPG when your panel provides it, movies, and series are supported through the standard Xtream Codes API. Exact catalogs depend on what your provider enables on your account.",
  },
  {
    question: "Can I use this Xtream player on a smart TV?",
    answer:
      "Yes. Open the site in the built-in browser on Samsung (Tizen) or LG (webOS) TVs, sign in with Xtream, and use the TV-optimized layout. Fire TV and Android TV browsers work too.",
  },
  {
    question: "Is the Xtream web player really free?",
    answer:
      `Yes. ${SITE_NAME} is free to use at iptvwebplayer.org. You only pay your IPTV provider for content, not us for the player.`,
  },
];

export function buildXtreamLandingJsonLd() {
  return [
    buildWebApplicationJsonLd({
      path: "/xtream-codes-player",
      name: `${SITE_NAME} — ${XTREAM_H1_KEYWORD}`,
      alternateName: ["Xtream web player", "online Xtream player", "Xtream IPTV browser"],
      description: XTREAM_SEO_DESCRIPTION,
      featureList: XTREAM_FEATURES.map((f) => f.title).join(", "),
    }),
    buildFaqPageJsonLd(XTREAM_FAQ),
  ];
}