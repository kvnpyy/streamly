"use client";

import type { StreamSourcesAccessPayload } from "@/lib/stream-sources/types";
import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";

const DEFAULT_ACCESS: StreamSourcesAccessPayload = {
  canUse: false,
  sourcesMode: false,
  grantedSources: [],
  iptvFallbackEnabled: true,
};

export function useStreamSourcesAccess() {
  const { status } = useSession();
  return useQuery({
    queryKey: ["stream-sources-access"],
    queryFn: async ({ signal }) => {
      const res = await fetch("/api/stream-sources/access", {
        cache: "no-store",
        signal,
      });
      if (res.status === 401) return DEFAULT_ACCESS;
      if (!res.ok) return DEFAULT_ACCESS;
      return (await res.json()) as StreamSourcesAccessPayload;
    },
    enabled: status === "authenticated",
    staleTime: 60_000,
  });
}

export function useCanUseStreamSources() {
  const q = useStreamSourcesAccess();
  return {
    ...q,
    data: q.data?.canUse === true,
  };
}