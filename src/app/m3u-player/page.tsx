import { ProductLandingJsonLd } from "@/components/landing/ProductLandingJsonLd";
import { ProductLandingPage } from "@/components/landing/ProductLandingPage";
import {
  DEMO_STREAM_ATTRIBUTION,
  LANDING_SHOTS,
  LIVE_TV_SCREENSHOT_CAPTION,
} from "@/lib/landing-screenshots";
import {
  buildM3uLandingJsonLd,
  M3U_FAQ,
  M3U_FEATURES,
  M3U_H1_AFTER,
  M3U_H1_BEFORE,
  M3U_H1_KEYWORD,
  M3U_HERO_KICKER,
  M3U_HERO_LEAD,
  M3U_HERO_TAGLINE,
  M3U_SEO_DESCRIPTION,
  M3U_SEO_KEYWORDS,
  M3U_SEO_TITLE,
  M3U_STEPS,
  M3U_TRUST_CHIPS,
} from "@/lib/seo-m3u-landing";
import { absoluteSiteUrl, SITE_NAME } from "@/lib/site-brand";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: M3U_SEO_TITLE,
  description: M3U_SEO_DESCRIPTION,
  keywords: [...M3U_SEO_KEYWORDS],
  alternates: { canonical: "/m3u-player" },
  openGraph: {
    type: "website",
    title: M3U_SEO_TITLE,
    description: M3U_SEO_DESCRIPTION,
    url: absoluteSiteUrl("/m3u-player"),
    siteName: SITE_NAME,
    locale: "en",
  },
  twitter: {
    card: "summary_large_image",
    title: M3U_SEO_TITLE,
    description: M3U_SEO_DESCRIPTION,
  },
};

export default function M3uPlayerPage() {
  return (
    <>
      <ProductLandingJsonLd graphs={buildM3uLandingJsonLd()} />
      <ProductLandingPage
        h1Keyword={M3U_H1_KEYWORD}
        h1Before={M3U_H1_BEFORE}
        h1After={M3U_H1_AFTER}
        kicker={M3U_HERO_KICKER}
        tagline={M3U_HERO_TAGLINE}
        lead={M3U_HERO_LEAD}
        trustChips={M3U_TRUST_CHIPS}
        featuresHeading="M3U playback, tuned for the web"
        featuresLead="Playlist URL, search, guide, and adaptive HLS in one tab."
        features={M3U_FEATURES}
        heroScreenshot={{
          shot: LANDING_SHOTS.m3uPlayer,
          frame: "browser",
          caption: "In-browser live player with channel switcher & PiP",
          attribution: DEMO_STREAM_ATTRIBUTION,
        }}
        previewStrip={{
          heading: "Guide & living-room layout",
          items: [
            {
              shot: LANDING_SHOTS.liveTvEpg,
              caption: LIVE_TV_SCREENSHOT_CAPTION,
            },
            {
              shot: LANDING_SHOTS.tvMode,
              frame: "tv",
              caption: "Smart TV Comfort mode with focus-friendly tiles",
            },
          ],
        }}
        stepsHeading="Three steps to play M3U online"
        steps={M3U_STEPS}
        faqHeading="M3U & M3U8 player FAQ"
        faq={M3U_FAQ}
        ctaHeading="Open the M3U web player"
        ctaLead="Free online M3U player — paste your playlist URL at iptvwebplayer.org and start watching in the browser."
        siblingProduct={{ href: "/xtream-codes-player", label: "Xtream player" }}
      />
    </>
  );
}