import type { UseQueryOptions } from "@tanstack/react-query";

export function catalogQueryOptionsWithoutCreds<T>(
  segment: string,
  queryFnResult: T
): UseQueryOptions<T, Error> {
  return {
    queryKey: ["catalog-disabled", segment] as const,
    queryFn: async () => queryFnResult,
    enabled: false,
    staleTime: 60_000,
    gcTime: 120_000,
    structuralSharing: false,
    refetchOnWindowFocus: false,
  };
}