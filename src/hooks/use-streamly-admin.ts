"use client";

import { useSession } from "next-auth/react";
import { useQuery } from "@tanstack/react-query";

export function useStreamlyAdmin() {
  const { status } = useSession();
  return useQuery({
    queryKey: ["streamly-admin-me"],
    queryFn: async ({ signal }) => {
      const res = await fetch("/api/admin/me", { cache: "no-store", signal });
      if (res.status === 401) return false;
      if (!res.ok) return false;
      const body = (await res.json()) as { admin?: boolean };
      return body.admin === true;
    },
    enabled: status === "authenticated",
    staleTime: 120_000,
  });
}