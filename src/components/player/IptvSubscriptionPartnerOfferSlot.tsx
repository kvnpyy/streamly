"use client";

import type { ResolvedIptvSubscriptionPartnerOffer } from "@/lib/iptv-subscription-partner-offer";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { cn } from "@/lib/utils";

type Props = {
  offer: ResolvedIptvSubscriptionPartnerOffer | null;
};

export function IptvSubscriptionPartnerOfferSlot({ offer }: Props) {
  const tv = useTvBrowser();
  if (!offer) return null;
  const linkClass = cn(
    "px-4 py-2.5 rounded-lg text-sm font-medium bg-white/10 hover:bg-white/20 text-white transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white/80 inline-flex items-center justify-center",
    tv && "min-w-[12rem] text-base py-3"
  );

  return (
    <div className="mt-8 w-full max-w-sm mx-auto border-t border-white/10 pt-6">
      <p className="text-white/70 text-sm leading-relaxed text-center">
        {offer.text}
      </p>
      <div className="mt-3 flex flex-col items-center gap-2">
        <a
          href={offer.url}
          target="_blank"
          rel="sponsored noopener noreferrer"
          data-tv-card-root={tv ? true : undefined}
          className={linkClass}
          aria-label={
            tv
              ? `${offer.buttonLabel} (sponsored link, opens in browser)`
              : undefined
          }
        >
          {offer.buttonLabel}
        </a>
        <span className="text-white/45 text-[11px] uppercase tracking-wider">
          Sponsored
        </span>
      </div>
    </div>
  );
}