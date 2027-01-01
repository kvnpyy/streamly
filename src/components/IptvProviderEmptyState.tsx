"use client";

import { StreamlyOnboardingConnect } from "@/components/StreamlyOnboardingConnect";
import { SITE_NAME } from "@/lib/site-brand";
import { cn } from "@/lib/utils";
import { Radio, X } from "lucide-react";
import { useState } from "react";

type IptvProviderEmptyStateProps = {
  title?: string;
  description?: string;
  className?: string;
};

export function IptvProviderEmptyState({
  title = "Live TV needs your provider",
  description = `Movies and series browse from our catalog. To watch live channels and IPTV playlists, connect an Xtream or M3U provider to your ${SITE_NAME} account.`,
  className,
}: IptvProviderEmptyStateProps) {
  const [connectOpen, setConnectOpen] = useState(false);

  return (
    <>
      <div
        className={cn(
          "relative overflow-hidden card px-6 py-12 sm:px-12 sm:py-16 text-center max-w-xl mx-auto",
          className
        )}
      >
        <div className="absolute inset-0 -z-10 opacity-70" aria-hidden>
          <div className="absolute -top-24 left-1/2 -translate-x-1/2 size-80 bg-(--brand)/20 blur-[90px] rounded-full" />
          <div className="absolute bottom-0 right-0 size-56 bg-(--brand-2)/10 blur-[70px] rounded-full" />
        </div>
        <ProviderEmptyIcon />
        <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-(--text) mt-5">
          {title}
        </h2>
        <p className="text-sm sm:text-base text-(--text-dim) mt-3 leading-relaxed max-w-md mx-auto">
          {description}
        </p>
        <button
          type="button"
          className="mt-8 inline-flex items-center justify-center gap-2 h-11 px-6 rounded-xl btn-brand text-sm font-medium"
          onClick={() => setConnectOpen(true)}
        >
          Add your provider
        </button>
      </div>

      {connectOpen ? (
        <div
          className="fixed inset-0 z-[80] flex flex-col bg-(--bg-0)"
          role="dialog"
          aria-modal="true"
          aria-labelledby="iptv-provider-connect-title"
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-white/10 px-4 py-3 sm:px-6">
            <p
              id="iptv-provider-connect-title"
              className="text-sm font-medium text-(--text)"
            >
              Connect provider
            </p>
            <button
              type="button"
              className="inline-flex size-9 items-center justify-center rounded-lg text-(--text-muted) hover:bg-white/10 hover:text-(--text) transition-colors"
              aria-label="Close"
              onClick={() => setConnectOpen(false)}
            >
              <X className="size-5" />
            </button>
          </div>
          <div className="flex-1 min-h-0 overflow-y-auto flex flex-col items-center justify-start sm:justify-center py-6 px-3 sm:px-6">
            <StreamlyOnboardingConnect />
          </div>
        </div>
      ) : null}
    </>
  );
}

function ProviderEmptyIcon() {
  return (
    <div className="mx-auto flex size-14 items-center justify-center rounded-2xl bg-white/5 border border-white/10 text-(--brand-2)">
      <Radio className="size-7" aria-hidden />
    </div>
  );
}