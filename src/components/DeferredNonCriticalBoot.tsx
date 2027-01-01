"use client";

import dynamic from "next/dynamic";
import { useDeferredMount } from "@/hooks/use-deferred-mount";
import { useTvSimpleMode } from "@/lib/tv-simple-mode";
import { TvHubPrefetch } from "@/components/tv/TvHubPrefetch";

const CatalogPrefetch = dynamic(
  () =>
    import("@/components/CatalogPrefetch").then((m) => ({
      default: m.CatalogPrefetch,
    })),
  { ssr: false }
);

const PerformanceHud = dynamic(
  () =>
    import("@/components/PerformanceHud").then((m) => ({
      default: m.PerformanceHud,
    })),
  { ssr: false }
);

const UxFrustrationMonitor = dynamic(
  () =>
    import("@/components/UxFrustrationMonitor").then((m) => ({
      default: m.UxFrustrationMonitor,
    })),
  { ssr: false }
);

export function DeferredNonCriticalBoot() {
  const tvSimple = useTvSimpleMode();
  const ready = useDeferredMount(2_400, 12_000);
  if (!ready) return tvSimple ? <TvHubPrefetch /> : null;
  if (tvSimple) {
    return <TvHubPrefetch />;
  }
  return (
    <>
      <CatalogPrefetch />
      <PerformanceHud />
      <UxFrustrationMonitor />
    </>
  );
}