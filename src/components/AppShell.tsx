"use client";

import { AppVersionBadge } from "@/components/AppVersionBadge";
import { BrowseMountGate } from "@/components/BrowseMountGate";
import { CommunityDiscordStrip } from "@/components/CommunityDiscordStrip";
import { SiteAnnouncementBanner } from "@/components/SiteAnnouncementBanner";
import { MobileBottomNav } from "@/components/MobileBottomNav";
import { MobileBottomNavReserve } from "@/components/MobileBottomNavReserve";
import { Sidebar } from "@/components/Sidebar";
import { StreamlyOnboardingConnect } from "@/components/StreamlyOnboardingConnect";
import { TopBar } from "@/components/TopBar";
import { TvTopNav } from "@/components/TvTopNav";
import { TvLivingRoomSpatialShell } from "@/components/tv/TvLivingRoomSpatialShell";
import { TvSubNav } from "@/components/tv/TvSubNav";
import { useAuthBootstrapReady } from "@/components/AuthSessionBootstrap";
import dynamic from "next/dynamic";
import { useTvBrowser } from "@/components/TvBrowserProvider";
import { useTvSimpleMode } from "@/lib/tv-simple-mode";
import { cn } from "@/lib/utils";
import { MOBILE_BOTTOM_NAV_CLEARANCE } from "@/lib/shell-layout";
import { peekAuthSessionBridge, useAuth, useAuthStoreHydrated } from "@/store/auth";
import { useSession } from "next-auth/react";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type CSSProperties, type ReactNode } from "react";
import { CatalogBrowseSearchProvider } from "@/lib/catalog-browse-search-context";
import { LiveSearchProvider } from "@/lib/live-search-context";
import { LIVE_PAGE_PATH } from "@/lib/use-live-page-search";
import { usePlayerDocumentOpen } from "@/lib/use-player-open";
import { usePlayer } from "@/store/player";
import { useDeferredMount } from "@/hooks/use-deferred-mount";
import { useGeoDefaultsBootstrap } from "@/hooks/use-geo-defaults-bootstrap";
import { useCatalogOnlyBrowse } from "@/hooks/use-catalog-only-browse";
import { resolveAppShellNoCredsGate } from "@/lib/app-shell-no-creds-view";
import { useStreamSourcesAccess } from "@/hooks/use-stream-sources-access";

const PlayerOverlay = dynamic(
  () => import("@/components/Player").then((m) => ({ default: m.PlayerOverlay })),
  { ssr: false, loading: () => null }
);

const LiveCategoryOverlayHost = dynamic(
  () =>
    import("@/components/LiveCategoryOverlayHost").then((m) => ({
      default: m.LiveCategoryOverlayHost,
    })),
  { ssr: false, loading: () => null }
);

export function AppShell({
  children,
  footer,
}: {
  children: ReactNode;
  footer?: ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const tv = useTvBrowser();
  const tvSimple = useTvSimpleMode();
  const isTvHub = pathname === "/app";
  /** Unmount browse UI during playback so EPG scans, virtual lists, and images don't compete with video. */
  const playerOpen = usePlayer((s) => s.open);
  const playerChunkReady = useDeferredMount(1_800, 15_000);
  const showPlayerShell = playerOpen || playerChunkReady;
  usePlayerDocumentOpen();
  const creds = useAuth((s) => s.creds);
  const persistReady = useAuthStoreHydrated();
  const cookieReady = useAuthBootstrapReady();
  const { data: session, status: sessionStatus } = useSession();

  const authGateReady = persistReady && (cookieReady || !!creds);
  const streamlySignedIn =
    sessionStatus === "authenticated" && Boolean(session?.user);
  const sessionKnown = sessionStatus !== "loading";
  const isSearchPage = pathname === "/app/search";
  const isLivePage = pathname === LIVE_PAGE_PATH;
  const { active: catalogOnlyBrowse, access: sourcesAccess } =
    useCatalogOnlyBrowse();
  const sourcesMode = useStreamSourcesAccess().data?.sourcesMode === true;
  const hideCommunityStrip =
    sourcesMode &&
    (pathname === "/app" ||
      pathname === "/app/search" ||
      pathname.startsWith("/app/movies") ||
      pathname.startsWith("/app/series"));

  useGeoDefaultsBootstrap();

  useEffect(() => {
    if (!authGateReady || creds) return;
    if (!sessionKnown) return;
    if (streamlySignedIn) return;
    if (peekAuthSessionBridge()) return;
    router.replace("/login");
  }, [authGateReady, creds, router, sessionKnown, streamlySignedIn]);

  useEffect(() => {
    if (!authGateReady || creds) return;
    if (!sessionKnown) return;
    if (streamlySignedIn) return;
    const id = window.setTimeout(() => {
      if (peekAuthSessionBridge()) return;
      if (window.location.pathname.startsWith("/app")) {
        window.location.assign("/login");
      }
    }, 3200);
    return () => window.clearTimeout(id);
  }, [authGateReady, creds, sessionKnown, streamlySignedIn]);

  if (!authGateReady) {
    return (
      <div className="min-h-screen grid place-items-center px-6">
        <div className="size-10 border-2 border-white/15 border-t-(--brand-2) rounded-full animate-spin" />
      </div>
    );
  }

  if (!creds) {
    const noCredsGate = resolveAppShellNoCredsGate({
      sessionKnown,
      streamlySignedIn,
      sourcesAccessReady: sourcesAccess.ready,
      catalogOnlyBrowse,
    });
    if (noCredsGate.kind === "loading") {
      return (
        <div className="min-h-screen grid place-items-center px-6">
          <div className="size-10 border-2 border-white/15 border-t-(--brand-2) rounded-full animate-spin" />
        </div>
      );
    }
    if (noCredsGate.kind === "onboarding") {
      return (
        <div className="flex min-h-screen flex-col bg-(--bg-0)">
          {tv && !tvSimple ? <TvTopNav /> : null}
          <main className="relative flex-1 min-w-0 flex flex-col">
            {!tvSimple && (
              <div
                className="absolute inset-0 z-0 bg-(--bg-0)/70 backdrop-blur-[2px]"
                aria-hidden
              />
            )}
            <div className="relative z-10 flex-1 flex flex-col items-center justify-start sm:justify-center overflow-y-auto py-6 sm:py-10 px-3 sm:px-6">
              <StreamlyOnboardingConnect />
              {footer ? (
                <div className="w-full max-w-lg mt-8 text-center">{footer}</div>
              ) : null}
            </div>
          </main>
          {showPlayerShell ? <PlayerOverlay /> : null}
          <AppVersionBadge />
        </div>
      );
    }
    if (noCredsGate.kind === "guest_sign_in") {
      return (
        <div className="min-h-screen grid place-items-center px-6">
          <div className="flex flex-col items-center gap-5 max-w-sm text-center">
            <div className="size-10 border-2 border-white/15 border-t-(--brand-2) rounded-full animate-spin" />
            <p className="text-xs text-(--text-muted)">
              Not signed in on this device. Use the same Xtream details as on your computer.
            </p>
            <a
              href="/login"
              className="inline-flex items-center justify-center rounded-xl btn-brand px-5 py-2.5 text-white font-medium"
              onClick={(e) => {
                e.preventDefault();
                window.location.assign(`${window.location.origin}/login`);
              }}
            >
              Sign in
            </a>
          </div>
        </div>
      );
    }
  }

  /* ── TV layout: full-width, minimal nav on hub ── */
  if (tv) {
    const mainInner = (
      <main
        className={cn(
          "flex-1 min-h-0 min-w-0 overflow-y-auto scroll-pt-20",
          isTvHub && "flex flex-col"
        )}
      >
        <div
          {...(tvSimple ? { "data-tv-content-root": "" } : {})}
          className={cn(
            "w-full mx-auto flex-1 flex flex-col",
            isTvHub
              ? "px-5 py-5 sm:px-8"
              : isLivePage
                ? "w-full flex-1 flex flex-col px-4 py-3 sm:px-6 sm:py-4"
                : "max-w-[1920px] px-4 sm:px-6 lg:px-8 py-4 sm:py-6"
          )}
        >
          <BrowseMountGate frozen={playerOpen}>{children}</BrowseMountGate>
          {footer}
        </div>
      </main>
    );

    return (
      <LiveSearchProvider>
        <div className="min-h-screen flex flex-col bg-(--bg-0)">
          <TvLivingRoomSpatialShell>
            {tvSimple ? (
              !isTvHub ? <TvSubNav key={pathname} /> : null
            ) : (
              <TvTopNav />
            )}
            <SiteAnnouncementBanner />
            <CatalogBrowseSearchProvider>{mainInner}</CatalogBrowseSearchProvider>
          </TvLivingRoomSpatialShell>
          {showPlayerShell ? <PlayerOverlay /> : null}
          {showPlayerShell && isLivePage ? <LiveCategoryOverlayHost /> : null}
          <AppVersionBadge />
        </div>
      </LiveSearchProvider>
    );
  }

  const mainColumn = (
    <main
      className={cn(
        "flex-1 min-w-0 flex flex-col min-h-screen",
        "pb-[var(--mobile-bottom-nav-clearance)] lg:pb-0"
      )}
      style={
        {
          ["--mobile-bottom-nav-clearance" as string]:
            MOBILE_BOTTOM_NAV_CLEARANCE,
        } as CSSProperties
      }
    >
      <TopBar />
      <SiteAnnouncementBanner />
      <div
        data-app-main-content
        className={cn(
          "app-main-content px-3 sm:px-6 lg:px-8",
          isSearchPage ? "pt-1 pb-4 sm:pt-3 sm:pb-6" : "py-4 sm:py-6"
        )}
      >
        {hideCommunityStrip ? (
          <div className="h-0 mb-0" aria-hidden />
        ) : (
          <CommunityDiscordStrip className="mb-4" />
        )}
        <BrowseMountGate frozen={playerOpen}>{children}</BrowseMountGate>
        {footer}
      </div>
    </main>
  );

  /* ── Desktop / mobile layout ── */
  return (
    <LiveSearchProvider>
      <div className="flex min-h-screen">
        <Sidebar />
        <CatalogBrowseSearchProvider>{mainColumn}</CatalogBrowseSearchProvider>
        <MobileBottomNavReserve />
        <MobileBottomNav />
        {showPlayerShell ? <PlayerOverlay /> : null}
        {showPlayerShell && isLivePage ? <LiveCategoryOverlayHost /> : null}
        <AppVersionBadge />
      </div>
    </LiveSearchProvider>
  );
}
