"use client";

import type { ResolvedIptvSubscriptionExpiredCta } from "@/lib/iptv-subscription-partner-offer";
import type { SiteAnnouncementConfig } from "@/lib/site-settings";
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

type SitePublicConfig = {
  announcement: SiteAnnouncementConfig | null;
  expiredCta: (ResolvedIptvSubscriptionExpiredCta & { ctaSubtext?: string | null }) | null;
};

const empty: SitePublicConfig = { announcement: null, expiredCta: null };

const SitePublicConfigContext = createContext<SitePublicConfig>(empty);

export function SitePublicConfigProvider({ children }: { children: ReactNode }) {
  const [cfg, setCfg] = useState<SitePublicConfig>(empty);
  useEffect(() => {
    let cancelled = false;
    void fetch("/api/site/public-config", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : empty))
      .then((data) => {
        if (cancelled || !data || typeof data !== "object") return;
        setCfg({
          announcement:
            data.announcement && typeof data.announcement === "object" ?
              (data.announcement as SiteAnnouncementConfig)
            : null,
          expiredCta:
            data.expiredCta && typeof data.expiredCta === "object" ?
              (data.expiredCta as ResolvedIptvSubscriptionExpiredCta)
            : null,
        });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const value = useMemo(() => cfg, [cfg]);
  return (
    <SitePublicConfigContext.Provider value={value}>
      {children}
    </SitePublicConfigContext.Provider>
  );
}

export function useSitePublicConfig(): SitePublicConfig {
  return useContext(SitePublicConfigContext);
}

/** Admin panel can bump public config after saves without a full reload. */
export function refreshSitePublicConfig(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event("streamly:site-public-config-refresh"));
}

export function useSitePublicConfigRefreshListener(
  onRefresh: () => void
): void {
  useEffect(() => {
    const handler = () => onRefresh();
    window.addEventListener("streamly:site-public-config-refresh", handler);
    return () =>
      window.removeEventListener("streamly:site-public-config-refresh", handler);
  }, [onRefresh]);
}