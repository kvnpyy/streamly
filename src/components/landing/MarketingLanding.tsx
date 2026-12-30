import { BrandMark } from "@/components/BrandMark";
import { PoweredByStreamlyLink } from "@/components/PoweredByStreamlyLink";
import { CommunityDiscordLink } from "@/components/CommunityDiscordLink";
import { CommunityGitHubFeedbackLink } from "@/components/CommunityGitHubFeedbackLink";
import { CommunityGitHubLink } from "@/components/CommunityGitHubLink";
import { LandingAppShowcase } from "@/components/landing/LandingAppShowcase";
import { LandingScreenshotFrame } from "@/components/landing/LandingScreenshotFrame";
import { LANDING_SHOTS, LIVE_TV_SCREENSHOT_CAPTION } from "@/lib/landing-screenshots";
import { UserContentDisclaimer } from "@/components/UserContentDisclaimer";
import { getAllBlogPosts } from "@/lib/blog/registry";
import {
  LANDING_COMPARE_CARDS,
  LANDING_COMPARE_HEADING,
  LANDING_COMPARE_LEAD,
  LANDING_CTA_HEADING,
  LANDING_CTA_LEAD,
  LANDING_DEVICE_HEADING,
  LANDING_DEVICE_LEAD,
  LANDING_DEVICE_PLATFORMS,
  LANDING_FAQ,
  LANDING_FAQ_HEADING,
  LANDING_FEATURES,
  LANDING_FEATURES_HEADING,
  LANDING_GUIDES_HEADING,
  LANDING_H1,
  LANDING_HERO_ASIDE,
  LANDING_HERO_LEAD,
  LANDING_HERO_TAGLINE,
  LANDING_STEPS,
  LANDING_STEPS_HEADING,
  type LandingFeatureIcon,
} from "@/lib/seo-landing";
import { PRODUCT_PAGES } from "@/lib/seo-product-shared";
import { SITE_NAME, SITE_TAGLINE } from "@/lib/site-brand";
import {
  ChevronRight,
  Film,
  Grid3x3,
  Link2,
  Monitor,
  Shield,
  Smartphone,
  Tv,
  User,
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

const COMPARE_ICONS: Record<(typeof LANDING_COMPARE_CARDS)[number]["icon"], LucideIcon> = {
  user: User,
  grid: Grid3x3,
};

const NAV_ANCHORS = [
  { href: "#showcase", label: "Screenshots" },
  { href: "#features", label: "Features" },
  { href: "#how", label: "How it works" },
  { href: "#faq", label: "FAQ" },
] as const;

const LANDING_BTN =
  "landing-btn-primary landing-focus-ring inline-flex items-center justify-center gap-2 rounded-lg px-5 py-2.5 text-sm font-semibold text-white min-h-10";

export function MarketingLanding() {
  const posts = getAllBlogPosts().slice(0, 2);

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#06070b] text-[#eef0f6] selection:bg-[#7c5cff]/35">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[100] focus:px-4 focus:py-2 focus:rounded-lg focus:bg-(--brand) focus:text-white focus:text-sm focus:font-medium landing-focus-ring"
      >
        Skip to content
      </a>

      <header className="sticky top-0 z-50 border-b border-white/8 bg-[#06070b]/90 backdrop-blur-md supports-[backdrop-filter]:bg-[#06070b]/85">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between gap-3">
          <Link
            href="/"
            className="flex items-center gap-2.5 shrink-0 landing-focus-ring rounded-lg"
          >
            <BrandMark size={10} variant="flat" />
            <div className="leading-tight">
              <span className="font-semibold text-sm block">{SITE_NAME}</span>
              <span className="text-[11px] text-(--text-muted) hidden sm:block">
                IPTV Web Player
              </span>
            </div>
          </Link>
          <nav
            className="flex items-center gap-0.5 sm:gap-1 text-sm"
            aria-label="Primary"
          >
            <div className="hidden md:flex items-center gap-0.5 mr-1">
              {NAV_ANCHORS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="text-(--text-muted) hover:text-(--text) transition-colors min-h-10 px-2.5 inline-flex items-center rounded-lg hover:bg-white/[0.04] landing-focus-ring"
                >
                  {item.label}
                </a>
              ))}
            </div>
            <Link
              href="/blog"
              className="text-(--text-muted) hover:text-(--text) transition-colors min-h-10 px-2 sm:px-2.5 inline-flex items-center rounded-lg hover:bg-white/[0.04] landing-focus-ring"
            >
              Blog
            </Link>
            <CommunityGitHubLink
              label="GitHub"
              className="hidden sm:inline-flex text-(--text-muted) hover:text-(--text) transition-colors min-h-10 px-2.5 rounded-lg hover:bg-white/[0.04] landing-focus-ring"
            />
            <CommunityDiscordLink
              label="Discord"
              className="hidden sm:inline-flex text-(--text-muted) hover:text-(--text) transition-colors min-h-10 px-2.5 rounded-lg hover:bg-white/[0.04] landing-focus-ring"
            />
            <Link href="/login" className={LANDING_BTN}>
              Open player
            </Link>
          </nav>
        </div>
      </header>

      <main id="main-content">
        <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-10 sm:pb-14">
          <div className="grid lg:grid-cols-[1.05fr_0.95fr] gap-8 lg:gap-12 items-center">
            <div className="min-w-0">
              <h1 className="text-[1.875rem] sm:text-4xl lg:text-[2.65rem] font-bold tracking-tight text-(--text) max-w-2xl text-balance leading-[1.12]">
                {LANDING_H1}
              </h1>
              <p className="mt-3 text-lg sm:text-xl text-(--text-dim) max-w-xl leading-snug">
                {LANDING_HERO_TAGLINE}
              </p>
              <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                <Link href="/login" className={`${LANDING_BTN} text-base min-h-12 px-7 py-3`}>
                  Open the player
                  <ChevronRight className="size-4" aria-hidden />
                </Link>
                <Link
                  href="/blog/how-to-self-host-streamly"
                  className="landing-focus-ring inline-flex items-center justify-center text-sm font-medium text-(--text-muted) min-h-11 hover:text-(--text) underline-offset-4 hover:underline transition-colors"
                >
                  Self-hosted IPTV player (Docker)
                </Link>
              </div>
              <p className="mt-5 text-[15px] sm:text-base text-(--text-dim) max-w-xl leading-relaxed">
                {LANDING_HERO_LEAD}
              </p>
              <p className="mt-4 text-sm text-(--text-muted) max-w-lg leading-relaxed flex gap-2">
                <Shield className="size-4 shrink-0 mt-0.5 text-(--text-dim)" aria-hidden />
                <span>{LANDING_HERO_ASIDE}</span>
              </p>
            </div>
            <div className="w-full max-w-lg mx-auto lg:max-w-none min-w-0">
              <LandingScreenshotFrame
                shot={LANDING_SHOTS.liveTvEpg}
                frame="browser"
                caption={LIVE_TV_SCREENSHOT_CAPTION}
                priority
              />
            </div>
          </div>
        </section>

        <LandingAppShowcase />

        <section
          id="features"
          className="scroll-mt-20 max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12"
          aria-labelledby="features-heading"
        >
          <h2
            id="features-heading"
            className="text-xl sm:text-2xl font-semibold text-(--text) mb-2 text-balance"
          >
            {LANDING_FEATURES_HEADING}
          </h2>
          <p className="text-(--text-dim) text-sm sm:text-base mb-6 max-w-2xl leading-relaxed">
            The same capabilities shown in the screenshots above.
          </p>
          <ul className="grid gap-x-8 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
            {LANDING_FEATURES.map((f) => {
              const Icon = FEATURE_ICONS[f.icon];
              return (
                <li key={f.title} className="flex gap-3 min-w-0">
                  <Icon
                    className="size-5 shrink-0 mt-0.5 text-(--text-muted)"
                    aria-hidden
                  />
                  <div className="min-w-0">
                    <h3 className="font-semibold text-(--text) mb-1 text-[15px] sm:text-base">
                      {f.title}
                    </h3>
                    <p className="text-sm text-(--text-dim) leading-relaxed">{f.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        <section
          id="how"
          className="scroll-mt-20 border-y border-white/8"
          aria-labelledby="how-heading"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
            <h2
              id="how-heading"
              className="text-xl sm:text-2xl font-semibold text-(--text) mb-8"
            >
              {LANDING_STEPS_HEADING}
            </h2>
            <ol className="grid gap-8 sm:grid-cols-3 sm:gap-6">
              {LANDING_STEPS.map((s) => (
                <li key={s.step}>
                  <span className="text-sm font-semibold text-(--brand-2) tabular-nums">
                    {s.step}
                  </span>
                  <h3 className="font-semibold text-(--text) mt-1 mb-1.5">{s.title}</h3>
                  <p className="text-sm text-(--text-dim) leading-relaxed">{s.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section
          className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12"
          aria-labelledby="compare-heading"
        >
          <h2
            id="compare-heading"
            className="text-xl sm:text-2xl font-semibold text-(--text) mb-3 text-balance"
          >
            {LANDING_COMPARE_HEADING}
          </h2>
          <p className="text-(--text-dim) max-w-3xl leading-relaxed mb-6 text-[15px] sm:text-base">
            {LANDING_COMPARE_LEAD}
          </p>
          <ul className="grid gap-6 sm:grid-cols-2">
            {LANDING_COMPARE_CARDS.map((card) => {
              const Icon = COMPARE_ICONS[card.icon];
              return (
                <li key={card.title} className="flex gap-3 min-w-0">
                  <Icon className="size-5 shrink-0 mt-0.5 text-(--text-muted)" aria-hidden />
                  <div>
                    <h3 className="font-semibold text-(--text) mb-1">{card.title}</h3>
                    <p className="text-sm text-(--text-dim) leading-relaxed">{card.body}</p>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>

        {posts.length > 0 && (
          <section
            className="max-w-6xl mx-auto px-4 sm:px-6 pb-10"
            aria-labelledby="guides-heading"
          >
            <h2
              id="guides-heading"
              className="text-xl sm:text-2xl font-semibold text-(--text) mb-5"
            >
              {LANDING_GUIDES_HEADING}
            </h2>
            <ul className="divide-y divide-white/10 border-y border-white/10">
              {posts.map((post) => (
                <li key={post.slug}>
                  <Link
                    href={`/blog/${post.slug}`}
                    className="landing-focus-ring group flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-1 py-4 hover:text-(--text) transition-colors"
                  >
                    <div className="min-w-0">
                      <h3 className="font-semibold text-(--text) group-hover:text-(--brand-2) transition-colors line-clamp-2">
                        {post.title}
                      </h3>
                      <p className="mt-1 text-sm text-(--text-dim) line-clamp-2 leading-relaxed">
                        {post.description}
                      </p>
                    </div>
                    <time
                      dateTime={post.publishedAt}
                      className="text-xs text-(--text-muted) shrink-0 sm:ml-4"
                    >
                      {new Date(post.publishedAt).toLocaleDateString("en-US", {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                      {" · "}
                      {post.readingMinutes} min
                    </time>
                  </Link>
                </li>
              ))}
            </ul>
            <Link
              href="/blog"
              className="landing-focus-ring inline-flex items-center gap-1 mt-4 text-sm text-(--brand-2) hover:underline underline-offset-2 min-h-10 rounded-lg"
            >
              All posts
              <ChevronRight className="size-3.5" aria-hidden />
            </Link>
          </section>
        )}

        <section
          className="max-w-6xl mx-auto px-4 sm:px-6 pb-10"
          aria-labelledby="players-heading"
        >
          <h2
            id="players-heading"
            className="text-xl sm:text-2xl font-semibold text-(--text) mb-5"
          >
            Xtream or M3U
          </h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {PRODUCT_PAGES.map((page) => (
              <li key={page.href}>
                <Link
                  href={page.href}
                  className="landing-focus-ring group block py-1"
                >
                  <h3 className="font-semibold text-(--text) group-hover:text-(--brand-2) transition-colors">
                    {page.title}
                  </h3>
                  <p className="mt-1 text-sm text-(--text-dim) leading-relaxed">{page.body}</p>
                  <span className="mt-2 inline-flex items-center gap-1 text-sm text-(--brand-2) font-medium">
                    Learn more
                    <ChevronRight className="size-3.5" />
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>

        <section
          id="devices"
          className="scroll-mt-20 border-y border-white/8"
          aria-labelledby="devices-heading"
        >
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
            <h2
              id="devices-heading"
              className="text-xl sm:text-2xl font-semibold text-(--text) mb-3 text-balance"
            >
              {LANDING_DEVICE_HEADING}
            </h2>
            <p className="text-(--text-dim) max-w-3xl leading-relaxed mb-4 text-[15px] sm:text-base">
              {LANDING_DEVICE_LEAD}
            </p>
            <p className="text-sm sm:text-[15px] text-(--text-dim) leading-relaxed max-w-3xl">
              {LANDING_DEVICE_PLATFORMS.join(" · ")}
            </p>
          </div>
        </section>

        <section
          id="faq"
          className="scroll-mt-20 max-w-3xl mx-auto px-4 sm:px-6 py-10 sm:py-12"
          aria-labelledby="faq-heading"
        >
          <h2
            id="faq-heading"
            className="text-xl sm:text-2xl font-semibold text-(--text) mb-5"
          >
            {LANDING_FAQ_HEADING}
          </h2>
          <div className="divide-y divide-white/10 border-y border-white/10">
            {LANDING_FAQ.map((item) => (
              <details key={item.question} className="group">
                <summary className="landing-focus-ring cursor-pointer list-none py-3.5 font-medium text-(--text) flex items-center justify-between gap-4 min-h-[48px] [&::-webkit-details-marker]:hidden">
                  <span className="text-left text-[15px] sm:text-base pr-2">{item.question}</span>
                  <ChevronRight
                    className="size-4 shrink-0 text-(--text-muted) transition-transform duration-200 group-open:rotate-90"
                    aria-hidden
                  />
                </summary>
                <p className="pb-4 text-sm sm:text-[15px] text-(--text-dim) leading-relaxed">
                  {item.answer}
                </p>
              </details>
            ))}
          </div>
        </section>

        <section className="border-t border-white/8" aria-labelledby="cta-heading">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 sm:py-14 text-center">
            <h2
              id="cta-heading"
              className="text-2xl sm:text-[1.75rem] font-bold text-(--text) text-balance"
            >
              {LANDING_CTA_HEADING}
            </h2>
            <p className="mt-3 text-(--text-dim) max-w-md mx-auto leading-relaxed text-[15px] sm:text-base">
              {LANDING_CTA_LEAD}
            </p>
            <Link
              href="/login"
              className={`${LANDING_BTN} mt-6 text-base min-h-12 px-8 py-3 mx-auto`}
            >
              Open the player
              <ChevronRight className="size-4" aria-hidden />
            </Link>
            <p className="mt-5 flex flex-col sm:flex-row items-center justify-center gap-2 sm:gap-4 text-sm text-(--text-muted)">
              <CommunityGitHubFeedbackLink
                label="Send feedback"
                className="landing-focus-ring hover:text-(--text) transition-colors min-h-10 inline-flex items-center"
              />
              <span className="hidden sm:inline text-white/20" aria-hidden>
                ·
              </span>
              <CommunityDiscordLink
                label="Join Discord"
                className="landing-focus-ring hover:text-(--text) transition-colors min-h-10 inline-flex items-center"
              />
              <span className="hidden sm:inline text-white/20" aria-hidden>
                ·
              </span>
              <a
                href="#features"
                className="landing-focus-ring hover:text-(--text) transition-colors min-h-10 inline-flex items-center"
              >
                See features
              </a>
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-white/8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-5">
            <div className="flex items-center gap-3">
              <BrandMark size={10} variant="flat" />
              <div>
                <p className="font-semibold text-sm">{SITE_NAME}</p>
                <p className="text-xs text-(--text-muted) mt-0.5">{SITE_TAGLINE}</p>
              </div>
            </div>
            <nav
              className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-(--text-muted)"
              aria-label="Footer"
            >
              {NAV_ANCHORS.map((item) => (
                <a
                  key={item.href}
                  href={item.href}
                  className="min-h-9 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
                >
                  {item.label}
                </a>
              ))}
              {PRODUCT_PAGES.map((page) => (
                <Link
                  key={page.href}
                  href={page.href}
                  className="min-h-9 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
                >
                  {page.title}
                </Link>
              ))}
              <Link
                href="/tv"
                className="min-h-9 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
              >
                Smart TV
              </Link>
              <Link
                href="/blog"
                className="min-h-9 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
              >
                Blog
              </Link>
              <Link
                href="/changelog"
                className="min-h-9 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
              >
                Changelog
              </Link>
              <CommunityGitHubLink
                label="GitHub"
                className="min-h-9 hover:text-(--text) landing-focus-ring rounded text-(--text-muted)"
              />
              <CommunityGitHubFeedbackLink
                label="Feedback"
                className="min-h-9 hover:text-(--text) landing-focus-ring rounded text-(--text-muted)"
              />
              <CommunityDiscordLink
                label="Discord"
                className="min-h-9 hover:text-(--text) landing-focus-ring rounded text-(--text-muted)"
              />
              <Link
                href="/login"
                className="min-h-9 inline-flex items-center hover:text-(--text) landing-focus-ring rounded"
              >
                Sign in
              </Link>
            </nav>
          </div>
          <UserContentDisclaimer />
          <div className="flex flex-wrap justify-center sm:justify-start gap-x-5 gap-y-1 text-sm text-(--text-muted)">
            <Link
              href="/legal/terms"
              className="min-h-9 inline-flex items-center underline underline-offset-2 hover:text-(--text) landing-focus-ring"
            >
              Terms
            </Link>
            <Link
              href="/legal/privacy"
              className="min-h-9 inline-flex items-center underline underline-offset-2 hover:text-(--text) landing-focus-ring"
            >
              Privacy
            </Link>
            <Link
              href="/changelog"
              className="min-h-9 inline-flex items-center underline underline-offset-2 hover:text-(--text) landing-focus-ring"
            >
              Changelog
            </Link>
            <CommunityGitHubLink
              label="GitHub"
              className="min-h-9 underline underline-offset-2 hover:text-(--text) landing-focus-ring text-(--text-muted)"
            />
            <CommunityGitHubFeedbackLink
              label="Feedback"
              className="min-h-9 underline underline-offset-2 hover:text-(--text) landing-focus-ring text-(--text-muted)"
            />
            <CommunityDiscordLink
              label="Discord"
              className="min-h-9 underline underline-offset-2 hover:text-(--text) landing-focus-ring text-(--text-muted)"
            />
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