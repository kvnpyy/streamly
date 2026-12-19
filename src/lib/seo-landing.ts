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

export const LANDING_HERO_KICKER = "Browser-based IPTV — not another app store hunt";

export const LANDING_HERO_TAGLINE =
  "Free online IPTV player for Xtream Codes and M3U — no download required.";

export const LANDING_HERO_LEAD =
  "Streamly is an IPTV web app that runs in Chrome, Safari, Firefox, or Edge on your MacBook, Windows PC, Linux machine, phone, or Samsung/LG smart TV browser. Sign in with Xtream or paste an M3U/M3U8 playlist and watch live TV, EPG, movies, and series in a tab — same subscription you already have, zero sideloaded APKs.";

export const LANDING_HERO_ASIDE =
  "We don't sell channels. You need your own subscription. Please follow your provider's terms and the law where you live.";

export const LANDING_FEATURES_HEADING = "What you actually get";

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
    body: "Channel grid and what's on now. I probably use the guide more than I should. Still beats guessing which match is on.",
    icon: "tv",
    wide: true,
  },
  {
    title: "Movies & series",
    body: "If your Xtream panel has VOD, you get posters and categories. Not a sad text-only list.",
    icon: "film",
  },
  {
    title: "Xtream Codes & M3U",
    body: "Server URL, username, password. Or an M3U link. That's it. No extra account with us.",
    icon: "link",
  },
  {
    title: "One URL, every screen",
    body: "Bookmark iptvwebplayer.org on your phone, iPad, or PC. Same Streamly everywhere. No installs per device.",
    icon: "devices",
  },
  {
    title: "TV browser mode",
    body: "Big tiles and remote-friendly focus. I watch in a Fire TV browser sometimes, so I refused to ship tiny buttons.",
    icon: "monitor",
  },
  {
    title: "Your creds stay yours",
    body: "Streamly doesn't sell playlists. Logins stay on your device. We proxy streams so HLS actually plays in the browser without CORS nonsense.",
    icon: "shield",
  },
];

export const LANDING_STEPS_HEADING = "Three steps, no app store";

export const LANDING_STEPS = [
  {
    step: "1",
    title: "Open & sign in",
    body: "Go to iptvwebplayer.org. Enter your Xtream server or M3U URL. Quick if you already have the details saved somewhere.",
  },
  {
    step: "2",
    title: "Browse your panel",
    body: "Live, movies, series. Whatever your provider exposes. Feels close to their native app, except it's a tab.",
  },
  {
    step: "3",
    title: "Press play",
    body: "HLS in the browser. No APK. No lecture from your roommate about unknown sources.",
  },
] as const;

export const LANDING_COMPARE_HEADING = "Not another reseller portal";

export const LANDING_COMPARE_LEAD =
  "Search for IPTV web player and you get a lot of white-label sites for resellers. Streamly isn't that. I made it for people who already have a sub and want a simple browser player. Not a business-in-a-box.";

export const LANDING_COMPARE_CARDS = [
  {
    title: "You, not a reseller",
    body: "Use the login your provider gave you. Watch at iptvwebplayer.org. I'm not selling you a panel.",
    icon: "user" as const,
  },
  {
    title: "Real Xtream browsing",
    body: "Categories, EPG, movies, series. Not a flat M3U dump with no metadata. If your panel has it, Streamly tries to show it right.",
    icon: "grid" as const,
  },
] as const;

export const LANDING_GUIDES_HEADING = "If you want to go deeper";

export const LANDING_FAQ_HEADING = "FAQ";

export const LANDING_CTA_HEADING = "Try the player";

export const LANDING_CTA_LEAD =
  "Free at iptvwebplayer.org. Bring your Xtream login or M3U playlist. I kept the UI quiet so you can watch.";

export const LANDING_FAQ = [
  {
    question: "What's an IPTV web player?",
    answer:
      "A website — not an app store download — that plays your provider's IPTV streams in the browser. You use your Xtream login or an M3U/M3U8 playlist for live TV, movies, and series. Streamly is a free IPTV browser player built for both formats.",
  },
  {
    question: "Is Streamly free? Do I need to install an app?",
    answer:
      "The player is 100% free at iptvwebplayer.org. There is no app download required — open the site, connect your provider, and watch. You still need your own paid IPTV subscription for content; we do not sell channels.",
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
      "Yes. Run Docker on your own VPS if you want a self-hosted IPTV web player. There is a Compose walkthrough on the blog — or use iptvwebplayer.org if you do not want to operate servers.",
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
