"use client";

import dynamic from "next/dynamic";
import { HomeStaticShell } from "@/components/home/HomeStaticShell";
import { TvMainHub } from "@/components/tv/TvMainHub";
import {
  HOME_AUTO_RICH_DELAY_MS,
  isHomeAutoRichDisabled,
} from "@/lib/home-performance";
import type { HomeRouteSurface } from "@/lib/home-route-surface";
import { scheduleLiveBrowseUiReady } from "@/lib/live-page-performance";
import { useStreamSourcesAccess } from "@/hooks/use-stream-sources-access";
import { useTvSimpleMode } from "@/lib/tv-simple-mode";
import { useDeferredMount } from "@/hooks/use-deferred-mount";
import { useAuth } from "@/store/auth";
import type { SourcesHomeInitialPayload } from "@/lib/sources-home-initial";
import { useEffect, useState } from "react";

const SourcesHomeDashboardLazy = dynamic(
  () =>
    import("@/components/sources/SourcesHomeDashboardLazy").then((m) => ({
      default: m.SourcesHomeDashboardLazy,
    })),
  { ssr: false, loading: () => <HomeStaticShell /> }
);

const HomePageLightLazy = dynamic(
  () =>
    import("@/components/home/HomePageLight").then((m) => ({
      default: m.HomePageLight,
    })),
  { ssr: false, loading: () => <HomeStaticShell /> }
);

const HomePageRich = dynamic(
  () =>
    import("@/components/home/HomePageRich").then((m) => ({
      default: m.HomePageRich,
    })),
  { ssr: false, loading: () => null }
);

export default function HomePageClient({
  initial,
  homeSurface,
  hasProvider = false,
  sourcesHomeActive = false,
  tvLivingRoom = false,
}: {
  initial?: SourcesHomeInitialPayload | null;
  homeSurface: HomeRouteSurface;
  hasProvider?: boolean;
  sourcesHomeActive?: boolean;
  tvLivingRoom?: boolean;
}) {
  const creds = useAuth((s) => s.creds);
  const tvSimple = useTvSimpleMode() || tvLivingRoom;
  const clientSourcesMode =
    useStreamSourcesAccess().data?.sourcesMode === true;
  const showSourcesHome =
    homeSurface === "tv-sources-home" ||
    homeSurface === "sources-home" ||
    sourcesHomeActive ||
    clientSourcesMode;
  const interactiveReady = useDeferredMount(160, 2_200);
  const [showRich, setShowRich] = useState(false);

  useEffect(() => {
    if (tvSimple || isHomeAutoRichDisabled() || showRich || !interactiveReady) {
      return;
    }
    return scheduleLiveBrowseUiReady(
      () => setShowRich(true),
      HOME_AUTO_RICH_DELAY_MS
    );
  }, [tvSimple, showRich, interactiveReady]);

  if (tvSimple && showSourcesHome && hasProvider) {
    if (!creds) {
      return null;
    }
  }

  if (tvSimple) {
    if (showSourcesHome) {
      return (
        <div data-sources-home-client-ready>
          <HomePageLightLazy
            creds={creds}
            showRichPrompt={false}
            onLoadRich={() => {}}
            initial={initial ?? undefined}
            sourcesHomeFromServer={
              sourcesHomeActive ||
              homeSurface === "tv-sources-home" ||
              homeSurface === "sources-home"
            }
          />
        </div>
      );
    }
    return <TvMainHub />;
  }

  if (showSourcesHome && (hasProvider || creds)) {
    if (!creds) {
      return null;
    }
    return (
      <div data-sources-home-client-ready>
        <HomePageLightLazy
          creds={creds}
          showRichPrompt={false}
          onLoadRich={() => setShowRich(true)}
          initial={initial ?? undefined}
          sourcesHomeFromServer={
            sourcesHomeActive ||
            homeSurface === "tv-sources-home" ||
            homeSurface === "sources-home"
          }
        />
      </div>
    );
  }

  if (!creds) {
    if (showSourcesHome) {
      return (
        <SourcesHomeDashboardLazy
          initial={initial ?? undefined}
        />
      );
    }
    return <HomeStaticShell />;
  }

  if (showSourcesHome) {
    return (
      <SourcesHomeDashboardLazy
        creds={creds}
        initial={initial ?? undefined}
      />
    );
  }

  if (!interactiveReady) {
    return <HomeStaticShell />;
  }

  const showRichPrompt = !showRich;

  return (
    <>
      <HomePageLightLazy
        creds={creds}
        showRichPrompt={showRichPrompt}
        onLoadRich={() => setShowRich(true)}
        initial={initial ?? undefined}
      />
      {showRich && <HomePageRich />}
    </>
  );
}