import {
  LANDING_DEVICE_HEADING,
  LANDING_DEVICE_LEAD,
  LANDING_DEVICE_PLATFORMS,
  LANDING_PRIVACY_SNIPPET,
} from "@/lib/seo-product-shared";
import {
  DEFAULT_SITE_URL,
  SITE_NAME,
  USER_CONTENT_DISCLAIMER_SHORT,
  absoluteSiteUrl,
} from "@/lib/site-brand";

export { LANDING_DEVICE_HEADING, LANDING_DEVICE_LEAD, LANDING_DEVICE_PLATFORMS };

export const SITE_SEO_TITLE =
  "IPTV Web Player — Free Online Browser Player & Web App | Streamly";

export const SITE_SEO_DESCRIPTION =
  "Free IPTV web player and IPTV browser player — no app download. Watch live TV online with Xtream Codes or M3U/M3U8 playlists in Chrome, Safari, Firefox, or Edge on MacBook, Windows, Linux, and smart TV browsers.";

export const SITE_SEO_KEYWORDS = [
  "IPTV Web Player",
  "IPTV web player",
  "iptv web player",
  "free online IPTV player",
  "IPTV browser player",
  "IPTV web app",
  "online IPTV player",
  "web IPTV player",
  "Xtream Codes web player",
  "M3U web player",
  "browser IPTV player",
  "watch IPTV in browser",
  "live TV web player",
  "Streamly",
  "iptvwebplayer",
] as const;

/** Keep H1 keyword-clear for SEO; voice lives in the subhead and sections below. */
export const LANDING_H1 =
  "Streamly — Free IPTV Web Player for Browser & TV";

export const LANDING_HERO_TAGLINE =
  "Free online IPTV player for Xtream Codes and M3U playlists.";

export const LANDING_HERO_LEAD =
  "One tab in Chrome, Safari, Firefox, or Edge — Mac, Windows, Linux, phone, or TV browser. Sign in with Xtream or paste an M3U URL, then watch live TV, the guide, movies, and series from your subscription.";

export const LANDING_HERO_ASIDE =
  "We don't sell channels. You need your own subscription. Please follow your provider's terms and the law where you live.";

export const LANDING_FEATURES_HEADING = "What you get";

export type LandingFeatureIcon =
  | "tv"
  | "film"
  | "link"
  | "devices"
  | "monitor"
  | "shield";

export type LandingFeature = {
  readonly title: string;
  readonly body: string;
  readonly icon: LandingFeatureIcon;
  readonly wide?: boolean;
};

export const LANDING_FEATURES: readonly LandingFeature[] = [
  {
    title: "Live TV + EPG",
    body: "Channel grid, Trending on TV, and a 12-hour guide when your provider sends EPG.",
    icon: "tv",
  },
  {
    title: "Movies & series",
    body: "Poster shelves, categories, and filters for on-demand titles.",
    icon: "film",
  },
  {
    title: "Xtream Codes & M3U",
    body: "Panel login or playlist URL. We never act as your reseller.",
    icon: "link",
  },
  {
    title: "One URL, every screen",
    body: "Same bookmark on phone, tablet, desktop, and TV browser.",
    icon: "devices",
  },
  {
    title: "TV browser mode",
    body: "Large tiles, clear focus ring, and remote-friendly Comfort layout.",
    icon: "monitor",
  },
  {
    title: "Your creds stay yours",
    body: "We don't sell playlists. Logins stay on your device; streams proxy for browser playback.",
    icon: "shield",
  },
];

export const LANDING_STEPS_HEADING = "Get started in three steps";

export const LANDING_STEPS = [
  {
    step: "1",
    title: "Open & sign in",
    body: "Open iptvwebplayer.org and enter Xtream or your M3U URL.",
  },
  {
    step: "2",
    title: "Browse your panel",
    body: "Live, movies, and series from whatever your panel exposes.",
  },
  {
    step: "3",
    title: "Press play",
    body: "HLS plays in the browser — no separate install.",
  },
] as const;

export const LANDING_COMPARE_HEADING = "Built for viewers with their own provider";

export const LANDING_COMPARE_LEAD =
  "Streamly is a browser player for the IPTV subscription you already have.";

export const LANDING_COMPARE_CARDS = [
  {
    title: "Your provider login",
    body: "Connect with credentials from your IPTV service. We don't sell panels or playlists.",
    icon: "user" as const,
  },
  {
    title: "Full Xtream browsing",
    body: "Categories, EPG, movies, and series when your panel provides them.",
    icon: "grid" as const,
  },
] as const;

export const LANDING_GUIDES_HEADING = "Guides on the blog";

export const LANDING_FAQ_HEADING = "Frequently asked questions";

export const LANDING_CTA_HEADING = "Open the player";

export const LANDING_CTA_LEAD =
  "Free at iptvwebplayer.org. Bring your Xtream login or M3U playlist and start watching.";

export const LANDING_FAQ = [
  {
    question: "What's an IPTV web player?",
    answer:
      "A website that plays your provider's IPTV streams in the browser. You use your Xtream login or an M3U/M3U8 playlist for live TV, movies, and series. Streamly is a free IPTV browser player built for both formats.",
  },
  {
    question: "Is Streamly free? Do I need to install an app?",
    answer:
      "The player is 100% free at iptvwebplayer.org. Open the site in your browser, connect your provider, and watch. You still need your own paid IPTV subscription for content; we do not sell channels.",
  },
  {
    question: "Does it work on MacBook, Windows, and Linux?",
    answer:
      "Yes. Use Chrome, Safari, Firefox, or Edge on macOS, Windows, or Linux. It is the same IPTV web app everywhere — bookmark one URL instead of juggling per-device installs.",
  },
  {
    question: "Can I watch on a smart TV without installing an app?",
    answer:
      "On many Samsung (Tizen) and LG (webOS) TVs, open the built-in browser and go to iptvwebplayer.org. Fire TV and Android TV browsers work too. See the Smart TV page for platform-specific tips.",
  },
  {
    question: "Does Streamly support Xtream Codes and M3U playlists?",
    answer:
      "Yes. Sign in with server URL, username, and password for Xtream panels, or paste an M3U/M3U8 link for playlist-style providers. Dedicated guides: Xtream Codes web player and M3U player online pages on this site.",
  },
  {
    question: "Which browsers work best?",
    answer:
      "Recent Chrome, Edge, Brave, Safari, and Firefox. Playback depends on what your provider sends — usually HLS (.m3u8). Safari on Mac is often smooth; Windows Chrome is well tested for live TV.",
  },
  {
    question: "Does Streamly sell channels or playlists?",
    answer: `No. ${USER_CONTENT_DISCLAIMER_SHORT}`,
  },
  {
    question: "How does Streamly handle my playlist and privacy?",
    answer: LANDING_PRIVACY_SNIPPET,
  },
  {
    question: "Can I self-host Streamly?",
    answer:
      "Yes. Run Docker on your own VPS if you want a self-hosted IPTV web player. There is a Compose walkthrough on the blog — or use iptvwebplayer.org if you prefer a hosted setup.",
  },
  {
    question: "Where can I get help or suggest features?",
    answer:
      "Join the official Streamly Discord (discord.gg/QGFKJt9t7A) for setup help and release notes. Use GitHub Discussions (Feedback & Ideas) for feature ideas. Email is best for account, privacy, and legal requests — links are in the footer or Settings.",
  },
] as const;

export function buildLandingFaqJsonLd() {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: LANDING_FAQ.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildLandingSoftwareJsonLd() {
  const url = absoluteSiteUrl("/");
  return {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: SITE_NAME,
    alternateName: ["IPTV Web Player", "iptvwebplayer"],
    applicationCategory: "MultimediaApplication",
    operatingSystem: "Web",
    description:
      "Free IPTV web player and browser app for Xtream Codes and M3U/M3U8 playlists. Live TV, movies, series, and EPG online — no install.",
    url,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: LANDING_FEATURES.map((f) => f.title).join(", "),
    isAccessibleForFree: true,
  };
}

export function buildLandingWebSiteJsonLd() {
  const origin = DEFAULT_SITE_URL.replace(/\/$/, "");
  return {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Streamly — Free IPTV Web Player",
    alternateName: [SITE_NAME, "IPTV Web Player", "IPTV browser player"],
    url: origin,
    description:
      "Free online IPTV web player for Xtream Codes and M3U playlists — live TV in your browser with no app download.",
    potentialAction: {
      "@type": "SearchAction",
      target: `${origin}/login`,
      name: "Open IPTV Web Player sign in",
    },
  };
}