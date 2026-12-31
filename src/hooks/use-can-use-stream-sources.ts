"use client";

import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";

export function useCanUseStreamSources() {
  const { status } = useSession();
  return useQuery({
    queryKey: ["stream-sources-access"],
    queryFn: async ({ signal }) => {
      const res = await fetch("/api/stream-sources/access", {
        cache: "no-store",
        signal,
      });
      if (!res.ok) return false;
      const data = (await res.json()) as { canUse?: boolean };
      return data.canUse === true;
    },
    enabled: status === "authenticated",
    staleTime: 60_000,
  });
}