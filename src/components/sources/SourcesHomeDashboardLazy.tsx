"use client";

import dynamic from "next/dynamic";
import type { SourcesHomeInitialPayload } from "@/lib/sources-home-initial";
import type { XtreamCredentials } from "@/lib/xtream-types";
import { SourcesBrowseSkeleton } from "@/components/sources/SourcesHomeDashboard";

const SourcesHomeDashboard = dynamic(
  () =>
    import("@/components/sources/SourcesHomeDashboard").then((m) => ({
      default: m.SourcesHomeDashboard,
    })),
  { ssr: false, loading: () => <SourcesBrowseSkeleton /> }
);

export function SourcesHomeDashboardLazy({
  creds,
  initial,
}: {
  creds?: XtreamCredentials;
  initial?: SourcesHomeInitialPayload;
}) {
  return <SourcesHomeDashboard creds={creds} initial={initial} />;
}