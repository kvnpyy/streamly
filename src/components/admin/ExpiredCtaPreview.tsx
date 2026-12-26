"use client";

import type { ResolvedIptvSubscriptionExpiredCta } from "@/lib/iptv-subscription-partner-offer";
import { cn } from "@/lib/utils";

export function ExpiredCtaPreview({
  preview,
}: {
  preview: (ResolvedIptvSubscriptionExpiredCta & { ctaSubtext?: string | null }) | null;
}) {
  if (!preview) {
    return (
      <p className="text-sm text-(--text-dim) italic">
        CTA hidden — enable and fill required fields to preview.
      </p>
    );
  }

  return (
    <div className="rounded-xl border border-(--line) bg-black/60 p-6 text-center max-w-md mx-auto">
      <p className="text-xs text-(--text-muted) uppercase tracking-wider mb-4">
        Expired overlay preview
      </p>
      <p className="text-amber-100/95 text-lg font-semibold">{preview.ctaHeadline}</p>
      {preview.ctaSubtext ? (
        <p className="text-white/70 text-sm mt-2">{preview.ctaSubtext}</p>
      ) : null}
      <div className="mt-4 flex flex-col items-center gap-2">
        <span
          className={cn(
            "relative inline-flex flex-col items-center px-5 py-3 rounded-xl text-sm font-semibold text-white btn-brand"
          )}
        >
          {preview.buttonBadge ? (
            <span className="absolute -top-2.5 right-2 px-2 py-0.5 rounded-full bg-amber-400 text-amber-950 text-[10px] font-bold uppercase">
              {preview.buttonBadge}
            </span>
          ) : null}
          {preview.buttonLabel}
        </span>
        {preview.showSponsored ? (
          <span className="text-white/45 text-[11px] uppercase tracking-wider">
            Sponsored
          </span>
        ) : null}
      </div>
    </div>
  );
}