"use client";

import { AuthSessionBootstrap } from "@/components/AuthSessionBootstrap";
import { ChunkLoadRecovery } from "@/components/ChunkLoadRecovery";
import { DeferredNonCriticalBoot } from "@/components/DeferredNonCriticalBoot";
import { CategoryVisibilitySyncBootstrap } from "@/components/CategoryVisibilitySyncBootstrap";
import { FavoritesSyncBootstrap } from "@/components/FavoritesSyncBootstrap";
import { PrefsRehydrateBootstrap } from "@/components/PrefsRehydrateBootstrap";
import { CookieConsentBar } from "@/components/CookieConsentBar";
import { LivingRoomBootstrap } from "@/components/LivingRoomBootstrap";
import { TvBrowserProvider } from "@/components/TvBrowserProvider";
import { ToastHost } from "@/components/ToastHost";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "framer-motion";
import { SessionProvider } from "next-auth/react";
import { useState } from "react";
import { TvServerHintsProvider } from "@/lib/tv-server-hints";
import { useTvSimpleMode } from "@/lib/tv-simple-mode";
import { SitePublicConfigProvider } from "@/lib/site-public-config-context";

function TvLeanChrome() {
  const tvSimple = useTvSimpleMode();
  if (tvSimple) return null;
  return <CookieConsentBar />;
}

export function Providers({
  children,
  tvServerHint = false,
  silkHint = false,
}: {
  children: React.ReactNode;
  tvServerHint?: boolean;
  silkHint?: boolean;
}) {
  const [client] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 1000 * 60 * 5,
            gcTime: 1000 * 60 * 30,
            refetchOnWindowFocus: false,
            /** Large IPTV arrays — deep compare on every notify causes multi‑ms jank. */
            structuralSharing: false,
            retry: (failureCount, error) => {
              if (failureCount >= 1) return false;
              const msg =
                error instanceof Error ? error.message : String(error);
              if (
                /\b502\b|Bad Gateway|\b503\b|\b504\b|gateway|timeout/i.test(msg)
              ) {
                return false;
              }
              return true;
            },
          },
        },
      })
  );
  return (
    <SessionProvider>
      <MotionConfig reducedMotion="user">
        <TvServerHintsProvider tvServerHint={tvServerHint} silkHint={silkHint}>
          <AuthSessionBootstrap>
          <PrefsRehydrateBootstrap>
            <FavoritesSyncBootstrap>
              <CategoryVisibilitySyncBootstrap />
              <TvBrowserProvider>
                <LivingRoomBootstrap />
                <QueryClientProvider client={client}>
                  <SitePublicConfigProvider>
                  <ChunkLoadRecovery />
                  <DeferredNonCriticalBoot />
                  {children}
                  </SitePublicConfigProvider>
                  <TvLeanChrome />
                  <ToastHost />
                </QueryClientProvider>
              </TvBrowserProvider>
            </FavoritesSyncBootstrap>
          </PrefsRehydrateBootstrap>
        </AuthSessionBootstrap>
        </TvServerHintsProvider>
      </MotionConfig>
    </SessionProvider>
  );
}
