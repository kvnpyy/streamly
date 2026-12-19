import { ProductLandingJsonLd } from "@/components/landing/ProductLandingJsonLd";
import { ProductLandingPage } from "@/components/landing/ProductLandingPage";
import { LANDING_SHOTS, LIVE_TV_SCREENSHOT_CAPTION } from "@/lib/landing-screenshots";
import {
  buildXtreamLandingJsonLd,
  XTREAM_FAQ,
  XTREAM_FEATURES,
  XTREAM_H1_AFTER,
  XTREAM_H1_BEFORE,
  XTREAM_H1_KEYWORD,
  XTREAM_HERO_KICKER,
  XTREAM_HERO_LEAD,
  XTREAM_HERO_TAGLINE,
  XTREAM_SEO_DESCRIPTION,
  XTREAM_SEO_KEYWORDS,
  XTREAM_SEO_TITLE,
  XTREAM_STEPS,
  XTREAM_TRUST_CHIPS,
} from "@/lib/seo-xtream-landing";
import { absoluteSiteUrl, SITE_NAME } from "@/lib/site-brand";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: XTREAM_SEO_TITLE,
  description: XTREAM_SEO_DESCRIPTION,
  keywords: [...XTREAM_SEO_KEYWORDS],
  alternates: { canonical: "/xtream-codes-player" },
  openGraph: {
    type: "website",
    title: XTREAM_SEO_TITLE,
    description: XTREAM_SEO_DESCRIPTION,
    url: absoluteSiteUrl("/xtream-codes-player"),
    siteName: SITE_NAME,
    locale: "en",
  },
  twitter: {
    card: "summary_large_image",
    title: XTREAM_SEO_TITLE,
    description: XTREAM_SEO_DESCRIPTION,
  },
};

export default function XtreamCodesPlayerPage() {
  return (
    <>
      <ProductLandingJsonLd graphs={buildXtreamLandingJsonLd()} />
      <ProductLandingPage
        h1Keyword={XTREAM_H1_KEYWORD}
        h1Before={XTREAM_H1_BEFORE}
        h1After={XTREAM_H1_AFTER}
        kicker={XTREAM_HERO_KICKER}
        tagline={XTREAM_HERO_TAGLINE}
        lead={XTREAM_HERO_LEAD}
        trustChips={XTREAM_TRUST_CHIPS}
        featuresHeading="Built for real Xtream panels"
        featuresLead="Browser client for the subscription you already pay for."
        features={XTREAM_FEATURES}
        heroScreenshot={{
          shot: LANDING_SHOTS.liveTvEpg,
          frame: "browser",
          caption: LIVE_TV_SCREENSHOT_CAPTION,
        }}
        previewStrip={{
          heading: "Movies, VOD & TV layout",
          items: [
            {
              shot: LANDING_SHOTS.moviesVod,
              caption: "Poster library with ratings and filters",
            },
            {
              shot: LANDING_SHOTS.tvMode,
              frame: "tv",
              caption: "Comfort TV mode for remote browsing",
            },
          ],
        }}
        stepsHeading="Three steps to stream Xtream in the browser"
        steps={XTREAM_STEPS}
        faqHeading="Xtream web player FAQ"
        faq={XTREAM_FAQ}
        ctaHeading="Open the Xtream web player"
        ctaLead="Free at iptvwebplayer.org. Enter your panel once and watch live TV, movies, and series from any browser."
        siblingProduct={{ href: "/m3u-player", label: "M3U player" }}
      />
    </>
  );
}