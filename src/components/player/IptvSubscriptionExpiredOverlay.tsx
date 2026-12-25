"use client";

import { SUBSCRIPTION_EXPIRED_RENEW_LINE } from "@/lib/iptv-subscription-expired";
import {
  resolveIptvSubscriptionPartnerOffer,
} from "@/lib/iptv-subscription-partner-offer";
import { IptvSubscriptionPartnerOfferSlot } from "@/components/player/IptvSubscriptionPartnerOfferSlot";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { Loader2 } from "lucide-react";

type Props = {
  headline: string;
  checking: boolean;
  onCheckAgain: () => void;
  onClosePlayer: () => void;
  className?: string;
};

export function IptvSubscriptionExpiredOverlay({
  headline,
  checking,
  onCheckAgain,
  onClosePlayer,
  className,
}: Props) {
  const tv = useTvBrowser();
  const partnerOffer = resolveIptvSubscriptionPartnerOffer();
  const btnClass = cn(
    "px-4 py-2.5 rounded-lg text-sm font-medium transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80",
    tv && "min-w-[10rem] text-base py-3"
  );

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
        <div className="mt-6 flex flex-col sm:flex-row flex-wrap gap-2 justify-center">
          <button
            type="button"
            data-tv-card-root={tv ? true : undefined}
            disabled={checking}
            onClick={onCheckAgain}
            className={cn(btnClass, "btn-brand disabled:opacity-60")}
          >
            {checking ? (
              <span className="inline-flex items-center gap-2 justify-center">
                <Loader2 className="size-4 animate-spin" aria-hidden />
                Checking…
              </span>
            ) : (
              "Check again"
            )}
          </button>
          <Link
            href="/app/settings#playlists"
            data-tv-card-root={tv ? true : undefined}
            onClick={onClosePlayer}
            className={cn(
              btnClass,
              "bg-white/10 hover:bg-white/20 text-white inline-flex items-center justify-center"
            )}
          >
            Switch provider
          </Link>
        </div>
        <IptvSubscriptionPartnerOfferSlot offer={partnerOffer} />
      </div>
    </div>
  );
}