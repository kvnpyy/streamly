"use client";

import dynamic from "next/dynamic";
import { HomePageLight } from "@/components/home/HomePageLight";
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
import type { XtreamCredentials } from "@/lib/xtream-types";
import { useEffect, useState } from "react";

const HomePageLightDeferred = dynamic(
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
  serverCreds = null,
  sourcesHomeActive = false,
  tvLivingRoom = false,
}: {
  initial?: SourcesHomeInitialPayload | null;
  homeSurface: HomeRouteSurface;
  serverCreds?: XtreamCredentials | null;
  sourcesHomeActive?: boolean;
  tvLivingRoom?: boolean;
}) {
  const storeCreds = useAuth((s) => s.creds);
  const creds = storeCreds ?? serverCreds;
  const tvSimple = useTvSimpleMode() || tvLivingRoom;
  const clientSourcesMode =
    useStreamSourcesAccess().data?.sourcesMode === true;
  const showSourcesHome =
    homeSurface === "tv-sources-home" ||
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

  if (tvSimple) {
    if (showSourcesHome) {
      return (
        <HomePageLight
          creds={creds}
          showRichPrompt={false}
          onLoadRich={() => {}}
          initial={initial ?? undefined}
          sourcesHomeFromServer={sourcesHomeActive || homeSurface === "tv-sources-home"}
        />
      );
    }
    return <TvMainHub />;
  }

  if (!creds) {
    if (showSourcesHome) {
      return (
        <HomePageLight
          creds={null}
          showRichPrompt={false}
          onLoadRich={() => {}}
          initial={initial ?? undefined}
        />
      );
    }
    return <HomeStaticShell />;
  }

  if (!interactiveReady) {
    return <HomeStaticShell />;
  }

  const showRichPrompt = !showRich;

  return (
    <>
      <HomePageLightDeferred
        creds={creds}
        showRichPrompt={showRichPrompt}
        onLoadRich={() => setShowRich(true)}
        initial={initial ?? undefined}
      />
      {showRich && <HomePageRich />}
    </>
  );
}