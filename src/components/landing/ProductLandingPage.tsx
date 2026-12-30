import { BrandMark } from "@/components/BrandMark";
import { PoweredByStreamlyLink } from "@/components/PoweredByStreamlyLink";
import { CommunityDiscordLink } from "@/components/CommunityDiscordLink";
import { CommunityGitHubFeedbackLink } from "@/components/CommunityGitHubFeedbackLink";
import { CommunityGitHubLink } from "@/components/CommunityGitHubLink";
import { LandingPreviewStrip, type LandingPreviewItem } from "@/components/landing/LandingPreviewStrip";
import { LandingScreenshotFrame } from "@/components/landing/LandingScreenshotFrame";
import { LandingSectionEyebrow } from "@/components/landing/LandingSectionEyebrow";
import type { LandingScreenshot } from "@/lib/landing-screenshots";
import { UserContentDisclaimer } from "@/components/UserContentDisclaimer";
import {
  LANDING_DEVICE_HEADING,
  LANDING_DEVICE_LEAD,
  LANDING_DEVICE_PLATFORMS,
} from "@/lib/seo-product-shared";
import type { LandingFeature, LandingFeatureIcon } from "@/lib/seo-landing";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site-brand";
import { cn } from "@/lib/utils";
import {
  ChevronRight,
  Film,
  Link2,
  Monitor,
  Shield,
  Smartphone,
  Tv,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

const FEATURE_ICONS: Record<LandingFeatureIcon, LucideIcon> = {
  tv: Tv,
  film: Film,
  link: Link2,
  devices: Smartphone,
  monitor: Monitor,
  shield: Shield,
};

type Step = { readonly step: string; readonly title: string; readonly body: string };

type FaqItem = { readonly question: string; readonly answer: string };

export type ProductLandingPageProps = {
  h1Keyword: string;
  h1Before: string;
  h1After: string;
  kicker: string;
  tagline: string;
  lead: string;
  trustChips: readonly string[];
  featuresHeading: string;
  featuresLead: string;
  features: readonly LandingFeature[];
  stepsHeading: string;
  steps: readonly Step[];
  faqHeading: string;
  faq: readonly FaqItem[];
  ctaHeading: string;
  ctaLead: string;
  siblingProduct?: { href: string; label: string };
  heroScreenshot?: {
    shot: LandingScreenshot;
    frame?: "browser" | "tv" | "plain";
    caption?: string;
    attribution?: string;
  };
  previewStrip?: { heading: string; items: readonly LandingPreviewItem[] };
};

const FOOTER_PRODUCT_LINKS = [
  { href: "/xtream-codes-player", label: "Xtream player" },
  { href: "/m3u-player", label: "M3U player" },
] as const;

export function ProductLandingPage({
  h1Keyword,
  h1Before,
  h1After,
  kicker,
  tagline,
  lead,
  trustChips,
  featuresHeading,
  featuresLead,
  features,
  stepsHeading,
  steps,
  faqHeading,
  faq,
  ctaHeading,
  ctaLead,
  siblingProduct,
  heroScreenshot,
  previewStrip,
}: ProductLandingPageProps) {
  return (
    <div className="min-h-screen bg-[#06070b] text-[#eef0f6] selection:bg-[#7c5cff]/35">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-(--brand) focus:text-white focus:text-sm focus:font-medium landing-focus-ring"
      >
        Skip to content
      </a>

      <div className="pointer-events-none fixed inset-0 -z-10 overflow-hidden">
        <div
          className="absolute inset-0 opacity-[0.35]"
          style={{
            backgroundImage:
              "radial-gradient(circle at 1px 1px, rgba(255,255,255,0.04) 1px, transparent 0)",
            backgroundSize: "28px 28px",
          }}
        />
        <div className="absolute -top-48 right-0 size-[560px] rounded-full bg-[#7c5cff]/16 blur-[130px]" />
        <div className="absolute bottom-0 -left-40 size-[480px] rounded-full bg-[#00e0c6]/10 blur-[110px]" />
      </div>

      <header className="sticky top-0 z-50 border-b border-white/8 bg-[#06070b]/80 backdrop-blur-xl supports-[backdrop-filter]:bg-[#06070b]/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 group landing-focus-ring rounded-lg"
          >
            <BrandMark size={10} className="transition-transform group-hover:scale-[1.03]" />
            <div className="leading-tight">
              <span className="font-semibold text-sm block">{SITE_NAME}</span>
              <span className="text-[11px] text-(--text-muted) hidden sm:block">
                IPTV Web Player
              </span>
            </div>
          </Link>
          <nav className="flex items-center gap-1 sm:gap-2 text-sm" aria-label="Primary">
            <Link
              href="/"
              className="hidden sm:inline-flex text-(--text-muted) hover:text-(--text) transition-colors min-h-10 px-3 items-center rounded-lg hover:bg-white/[0.04] landing-focus-ring"
            >
              Home
            </Link>
            {siblingProduct ? (
              <Link
                href={siblingProduct.href}
                className="hidden md:inline-flex text-(--text-muted) hover:text-(--text) transition-colors min-h-10 px-3 items-center rounded-lg hover:bg-white/[0.04] landing-focus-ring"
              >
                {siblingProduct.label}
              </Link>
            ) : null}
            <Link
              href="/login"
              className="inline-flex items-center justify-center rounded-xl btn-brand px-4 sm:px-5 py-2.5 text-sm font-semibold text-white min-h-10 shadow-[0_8px_28px_rgba(124,92,255,0.28)] landing-focus-ring"
            >
              Open player
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 sm:pt-14 pb-14 sm:pb-16">
          <div
            className={cn(
              "grid gap-10 lg:gap-14 items-center",
              heroScreenshot && "lg:grid-cols-[1.05fr_0.95fr]"
            )}
          >
            <div>
              <p className="inline-flex items-center gap-2 rounded-full border border-(--brand-2)/25 bg-(--brand-2)/8 px-3.5 py-1.5 text-xs sm:text-sm text-(--brand-2) font-medium mb-5">
                <span className="landing-live-dot size-1.5 rounded-full bg-(--brand-2) shrink-0" />
                <span>{kicker}</span>
              </p>
              <h1 className="text-[2rem] sm:text-4xl lg:text-[2.75rem] font-bold tracking-tight text-(--text) max-w-2xl text-balance leading-[1.1]">
                {h1Before}
                <span className="bg-gradient-to-r from-[#eef0f6] via-[#c4b5fd] to-[#00e0c6] bg-clip-text text-transparent">
                  {h1Keyword}
                </span>
                {h1After}
              </h1>
              <p className="mt-4 text-lg sm:text-xl font-medium text-(--text) max-w-xl leading-snug">
                {tagline}
              </p>
              <div className="mt-7 flex flex-col sm:flex-row sm:items-center gap-3">
                <Link
                  href="/login"
                  className="landing-focus-ring inline-flex items-center justify-center gap-2 rounded-xl btn-brand px-8 py-3.5 text-base font-semibold text-white min-h-12 shadow-[0_12px_40px_rgba(124,92,255,0.35)] hover:shadow-[0_16px_48px_rgba(124,92,255,0.42)] transition-shadow"
                >
                  Open player
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
              </div>
              <p className="mt-7 text-[15px] sm:text-base text-(--text-dim) max-w-xl leading-relaxed">
                {lead}
              </p>
              <ul className="mt-5 flex flex-wrap gap-2" aria-label="Highlights">
                {trustChips.map((label) => (
                  <li key={label} className="chip text-[11px] sm:text-xs">
                    {label}
                  </li>
                ))}
              </ul>
            </div>
            {heroScreenshot ? (
              <div className="landing-hero-preview lg:justify-self-end w-full max-w-lg mx-auto lg:max-w-none">
                <LandingScreenshotFrame
                  shot={heroScreenshot.shot}
                  frame={heroScreenshot.frame ?? "browser"}
                  caption={heroScreenshot.caption}
                  attribution={heroScreenshot.attribution}
                  priority
                />
              </div>
            ) : null}
          </div>
        </section>

        <section
          id="features"
          className="scroll-mt-24 max-w-6xl mx-auto px-4 sm:px-6 pb-16 sm:pb-20"
          aria-labelledby="product-features-heading"
        >
          <LandingSectionEyebrow>Features</LandingSectionEyebrow>
          <h2
            id="product-features-heading"
            className="text-xl sm:text-2xl lg:text-[1.75rem] font-semibold text-(--text) mb-3 text-balance"
          >
            {featuresHeading}
          </h2>
          <p className="text-(--text-dim) text-sm sm:text-base mb-8 max-w-2xl leading-relaxed">
            {featuresLead}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {features.map((f) => {
              const Icon = FEATURE_ICONS[f.icon];
              return (
                <li
                  key={f.title}
                  className="group landing-card-lift flex flex-col gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-5 hover:border-white/18 hover:bg-white/[0.05]"
                >
                  <span className="inline-flex size-10 shrink-0 items-center justify-center rounded-xl bg-(--brand)/15 text-(--brand-2) group-hover:bg-(--brand)/22 transition-colors">
                    <Icon className="size-5" aria-hidden />
                  </span>
                  <div>
                    <h3 className="font-semibold text-(--text) mb-1.5 text-[15px] sm:text-base">
                      {f.title}
                    </h3>
                    <p className="text-sm text-(--text-dim) leading-relaxed">{f.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {previewStrip ? (
          <div className="border-y border-white/8 bg-white/[0.02]">
            <LandingPreviewStrip heading={previewStrip.heading} items={previewStrip.items} />
          </div>
        ) : null}

        <section
          id="how"
          className="scroll-mt-24 border-y border-white/8 bg-white/[0.02]"
          aria-labelledby="product-how-heading"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
            <LandingSectionEyebrow>Setup</LandingSectionEyebrow>
            <h2
              id="product-how-heading"
              className="text-xl sm:text-2xl lg:text-[1.75rem] font-semibold text-(--text) mb-10"
            >
              {stepsHeading}
            </h2>
            <ol className="relative grid gap-10 sm:grid-cols-3 sm:gap-8">
              <div
                className="hidden sm:block absolute top-[1.125rem] left-[12%] right-[12%] h-px bg-gradient-to-r from-transparent via-white/15 to-transparent"
                aria-hidden
              />
              {steps.map((s) => (
                <li key={s.step} className="relative">
                  <span className="relative z-[1] inline-flex size-9 items-center justify-center rounded-full bg-gradient-to-br from-(--brand) to-[#5230f0] text-sm font-bold text-white shadow-[0_4px_20px_rgba(124,92,255,0.4)] ring-4 ring-[#06070b]">
                    {s.step}
                  </span>
                  <h3 className="font-semibold text-(--text) mt-4 mb-2">{s.title}</h3>
                  <p className="text-sm text-(--text-dim) leading-relaxed">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          id="devices"
          className="scroll-mt-24 max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16"
          aria-labelledby="product-devices-heading"
        >
          <LandingSectionEyebrow>Devices</LandingSectionEyebrow>
          <h2
            id="product-devices-heading"
            className="text-xl sm:text-2xl lg:text-[1.75rem] font-semibold text-(--text) mb-4 text-balance"
          >
            {LANDING_DEVICE_HEADING}
          </h2>
          <p className="text-(--text-dim) max-w-3xl leading-relaxed mb-8 text-[15px] sm:text-base">
            {LANDING_DEVICE_LEAD}
          </p>
          <ul className="flex flex-wrap gap-2" aria-label="Supported platforms">
            {LANDING_DEVICE_PLATFORMS.map((name) => (
              <li
                key={name}
                className="rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2 text-sm text-(--text-dim)"
              >
                {name}
              </li>
            ))}
          </ul>
        </section>

        <section
          id="faq"
          className="scroll-mt-24 max-w-3xl mx-auto px-4 sm:px-6 pb-16 sm:pb-20"
          aria-labelledby="product-faq-heading"
        >
          <LandingSectionEyebrow>FAQ</LandingSectionEyebrow>
          <h2
            id="product-faq-heading"
            className="text-xl sm:text-2xl font-semibold text-(--text) mb-6"
          >
            {faqHeading}
          </h2>
          <div className="space-y-2">
            {faq.map((item) => (
              <details
                key={item.question}
                className="group rounded-2xl border border-white/10 bg-white/[0.03] open:border-(--brand)/30 open:bg-white/[0.05] transition-colors"
              >
                <summary className="landing-focus-ring cursor-pointer list-none rounded-2xl px-5 py-4 font-medium text-(--text) flex items-center justify-between gap-4 min-h-[52px] [&::-webkit-details-marker]:hidden">
                  <span className="text-left text-[15px] sm:text-base pr-2">
                    {item.question}
                  </span>
                  <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.04] group-open:bg-(--brand)/15 transition-colors">
                    <ChevronRight className="size-4 text-(--text-muted) transition-transform duration-200 group-open:rotate-90 group-open:text-(--brand-2)" />
                  </span>
                </summary>
                <p className="px-5 pb-5 text-sm sm:text-[15px] text-(--text-dim) leading-relaxed border-t border-white/6 pt-4">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="border-t border-white/8" aria-labelledby="product-cta-heading">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-16 sm:py-20">
            <div className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-(--brand)/14 via-[#0b0d14] to-(--brand-2)/10 px-6 sm:px-10 py-10 sm:py-14 text-center">
              <div
                className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 size-64 rounded-full bg-(--brand)/20 blur-3xl"
                aria-hidden
              />
              <div className="relative">
                <BrandMark size={11} className="mx-auto mb-5" />
                <h2
                  id="product-cta-heading"
                  className="text-2xl sm:text-3xl font-bold text-(--text) text-balance"
                >
                  {ctaHeading}
                </h2>
                <p className="mt-4 text-(--text-dim) max-w-lg mx-auto leading-relaxed text-[15px] sm:text-base">
                  {ctaLead}
                </p>
                <div className="mt-8 flex flex-col sm:flex-row gap-3 justify-center items-center">
                  <Link
                    href="/login"
                    className="landing-focus-ring inline-flex items-center justify-center gap-2 rounded-xl btn-brand px-10 py-3.5 text-base font-semibold text-white min-h-12 w-full sm:w-auto shadow-[0_12px_40px_rgba(124,92,255,0.35)]"
                  >
                    Open player
                    <ChevronRight className="size-4" aria-hidden />
                  </Link>
                  <Link
                    href="/"
                    className="landing-focus-ring inline-flex items-center justify-center rounded-xl border border-white/12 px-6 py-3.5 text-sm font-medium text-(--text) min-h-12 w-full sm:w-auto hover:bg-white/[0.04]"
                  >
                    IPTV web player home
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12 space-y-8">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-6">
            <div className="flex items-center gap-3">
              <BrandMark size={10} />
              <div>
                <p className="font-semibold text-sm">{SITE_NAME}</p>
                <p className="text-xs text-(--text-muted) mt-0.5">{SITE_TAGLINE}</p>
              </div>
            </div>
            <nav
              className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-(--text-muted)"
              aria-label="Footer"
            >
              <Link href="/" className="min-h-10 inline-flex items-center hover:text-(--text) landing-focus-ring rounded">
                Home
              </Link>
              {FOOTER_PRODUCT_LINKS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="min-h-10 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                href="/tv"
                className="min-h-10 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
              >
                Smart TV
              </Link>
              <Link
                href="/login"
                className="min-h-10 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
              >
                Sign in
              </Link>
            </nav>
          </div>
          <UserContentDisclaimer />
          <div className="flex flex-wrap justify-center sm:justify-start gap-x-6 gap-y-2 text-sm text-(--text-muted)">
            <Link
              href="/legal/terms"
              className="min-h-10 inline-flex items-center underline underline-offset-2 hover:text-(--text) landing-focus-ring"
            >
              Terms
            </Link>
            <Link
              href="/legal/privacy"
              className="min-h-10 inline-flex items-center underline underline-offset-2 hover:text-(--text) landing-focus-ring"
            >
              Privacy
            </Link>
          </div>
          <p className="text-center sm:text-left text-xs text-(--text-muted)">
            {SITE_NAME} · iptvwebplayer.org
          </p>
          <p className="text-center sm:text-left">
            <PoweredByStreamlyLink />
          </p>
        </div>
      </footer>
    </div>
  );
}