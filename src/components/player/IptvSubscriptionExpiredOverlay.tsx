"use client";

import { trackExpiredCtaClicked } from "@/lib/analytics";
import { SUBSCRIPTION_EXPIRED_RENEW_LINE } from "@/lib/iptv-subscription-expired";
import { IPTV_EXPIRED_CTA_FOCUS_ATTR } from "@/lib/iptv-expired-overlay-focus";
import { useSitePublicConfig } from "@/lib/site-public-config-context";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { cn } from "@/lib/utils";
import { Loader2 } from "lucide-react";

type Props = {
  headline: string;
  manualChecking: boolean;
  checkAgainAvailable: boolean;
  onCheckAgain: () => void;
  className?: string;
};

export function IptvSubscriptionExpiredOverlay({
  headline,
  manualChecking,
  checkAgainAvailable,
  onCheckAgain,
  className,
}: Props) {
  const tv = useTvBrowser();
  const { expiredCta: cta } = useSitePublicConfig();
  const showCheckAgain = checkAgainAvailable && !manualChecking;
  const showManualChecking = manualChecking;

  const focusClass =
    "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80";

  return (
    <div
      className={cn(
        "absolute inset-0 z-[8] grid place-items-center bg-black/85 px-4",
        className
      )}
      role="alertdialog"
      aria-labelledby="iptv-subscription-expired-title"
      aria-describedby="iptv-subscription-expired-desc"
    >
      <div className="max-w-md w-full text-center">
        <h2
          id="iptv-subscription-expired-title"
          className="text-white text-lg sm:text-xl font-semibold leading-snug"
        >
          {headline}
        </h2>
        <p
          id="iptv-subscription-expired-desc"
          className="text-white/75 text-sm mt-3 leading-relaxed"
        >
          {SUBSCRIPTION_EXPIRED_RENEW_LINE}
        </p>

        <div className="mt-6 flex flex-col items-center gap-3">
          {showCheckAgain ? (
            <button
              type="button"
              data-tv-card-root={tv ? true : undefined}
              onClick={onCheckAgain}
              className={cn(
                "px-4 py-2.5 rounded-lg text-sm font-medium btn-brand transition-colors",
                focusClass,
                tv && "min-w-[10rem] text-base py-3"
              )}
            >
              Check again
            </button>
          ) : null}

          {showManualChecking ? (
            <div
              className="inline-flex items-center gap-2 text-white/80 text-sm py-2"
              aria-live="polite"
            >
              <Loader2 className="size-4 animate-spin" aria-hidden />
              Checking…
            </div>
          ) : null}

          {cta ? (
            <div className="w-full max-w-sm mt-2 pt-4 border-t border-white/10">
              <p className="text-amber-100/95 text-base sm:text-lg font-semibold leading-snug">
                {cta.ctaHeadline}
              </p>
              {cta.ctaSubtext ? (
                <p className="text-white/70 text-sm mt-2 leading-relaxed">
                  {cta.ctaSubtext}
                </p>
              ) : null}
              <div className="mt-4 flex flex-col items-center gap-2">
                <a
                  href={cta.url}
                  onClick={() => trackExpiredCtaClicked()}
                  target="_blank"
                  rel={
                    cta.showSponsored
                      ? "sponsored noopener noreferrer"
                      : "noopener noreferrer"
                  }
                  {...{ [IPTV_EXPIRED_CTA_FOCUS_ATTR]: "" }}
                  data-tv-card-root={tv ? true : undefined}
                  className={cn(
                    "relative inline-flex flex-col items-center justify-center px-5 py-3 rounded-xl text-sm sm:text-base font-semibold text-white btn-brand shadow-[0_0_24px_rgba(124,92,255,0.45)] motion-safe:animate-expired-cta-pulse",
                    focusClass,
                    tv && "min-w-[14rem] py-3.5"
                  )}
                  aria-label={
                    tv
                      ? `${cta.buttonLabel} (opens in browser)`
                      : undefined
                  }
                >
                  {cta.buttonBadge ? (
                    <span className="absolute -top-2.5 right-2 px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-bold uppercase tracking-wide shadow-md">
                      {cta.buttonBadge}
                    </span>
                  ) : null}
                  <span className="px-1 leading-snug text-center">
                    {cta.buttonLabel}
                  </span>
                </a>
                {cta.showSponsored ? (
                  <span className="text-white/45 text-[11px] uppercase tracking-wider">
                    Sponsored
                  </span>
                ) : null}
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}