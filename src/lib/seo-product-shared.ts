import { SITE_NAME, USER_CONTENT_DISCLAIMER_SHORT, absoluteSiteUrl } from "@/lib/site-brand";

export type ProductFaqItem = {
  readonly question: string;
  readonly answer: string;
};

export const LANDING_DEVICE_HEADING = "Works on the devices you already use";

export const LANDING_DEVICE_LEAD =
  "Chrome, Safari, Firefox, or Edge on Mac, Windows, and Linux. Samsung Tizen and LG webOS via the TV browser — same URL, no app store.";

export const LANDING_DEVICE_PLATFORMS = [
  "Google Chrome",
  "Safari",
  "Firefox",
  "Microsoft Edge",
  "MacBook & macOS",
  "Windows",
  "Linux",
  "Samsung Tizen",
  "LG webOS",
  "iPhone & iPad",
  "Android",
] as const;

export function buildFaqPageJsonLd(faq: readonly ProductFaqItem[]) {
  return {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: faq.map((item) => ({
      "@type": "Question",
      name: item.question,
      acceptedAnswer: {
        "@type": "Answer",
        text: item.answer,
      },
    })),
  };
}

export function buildWebApplicationJsonLd(opts: {
  path: string;
  name: string;
  alternateName: string[];
  description: string;
  featureList: string;
}) {
  const url = absoluteSiteUrl(opts.path);
  return {
    "@context": "https://schema.org",
    "@type": "WebApplication",
    name: opts.name,
    alternateName: opts.alternateName,
    applicationCategory: "MultimediaApplication",
    browserRequirements: "Requires a modern web browser with HTML5 video (HLS support).",
    operatingSystem: "Any",
    description: opts.description,
    url,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
    featureList: opts.featureList,
    isAccessibleForFree: true,
    provider: {
      "@type": "Organization",
      name: SITE_NAME,
    },
  };
}

export const PRODUCT_PAGES = [
  {
    href: "/xtream-codes-player",
    title: "Xtream Codes web player",
    body: "Live TV, VOD, series, and EPG from your Xtream panel — in the browser.",
  },
  {
    href: "/m3u-player",
    title: "M3U & M3U8 web player",
    body: "Paste a playlist URL and watch channels online with search and guide support.",
  },
] as const;

export const LANDING_PRIVACY_SNIPPET = `Your playlist URL or Xtream login stays on your device. ${SITE_NAME} does not sell channels or subscriptions. ${USER_CONTENT_DISCLAIMER_SHORT} Streams are proxied so HLS and TS can play in the browser without provider CORS blocking playback.`;