"use client";

import { catalogOnlyBrowseActive } from "@/lib/catalog-only-browse";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import { useAuth } from "@/store/auth";
import { useSession } from "next-auth/react";

export function useCatalogOnlyBrowse() {
  const creds = useAuth((s) => s.creds);
  const { status } = useSession();
  const access = useSourcesAccessState();
  const streamSignedIn = status === "authenticated";
  const active = catalogOnlyBrowseActive({
    accessReady: access.ready,
    streamSignedIn,
    hasCreds: Boolean(creds),
    sourcesMode: access.sourcesMode,
  });
  return { active, access, creds, streamSignedIn };
}