"use client";

import type { VodCatalogKind, VodCatalogMetadata } from "@/lib/vod-metadata/types";
import { useQuery } from "@tanstack/react-query";

export function useVodCatalogMetadata(opts: {
  kind: VodCatalogKind;
  title?: string | null;
  year?: string | null;
  imdbId?: string | null;
  tmdbId?: string | null;
  resumeSeason?: number | null;
  resumeEpisode?: number | null;
  enabled?: boolean;
}) {
  const title = opts.title?.trim() ?? "";
  const enabled =
    opts.enabled !== false && Boolean(title || opts.imdbId?.trim());

  return useQuery({
    queryKey: [
      "vod-catalog-metadata",
      opts.kind,
      title,
      opts.year,
      opts.imdbId,
      opts.tmdbId,
      opts.resumeSeason,
      opts.resumeEpisode,
    ],
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({
        kind: opts.kind,
        title,
      });
      if (opts.year) params.set("year", opts.year);
      if (opts.imdbId) params.set("imdbId", opts.imdbId);
      if (opts.tmdbId) params.set("tmdbId", opts.tmdbId);
      if (opts.resumeSeason != null) {
        params.set("resumeSeason", String(opts.resumeSeason));
      }
      if (opts.resumeEpisode != null) {
        params.set("resumeEpisode", String(opts.resumeEpisode));
      }
      const res = await fetch(`/api/catalog/metadata?${params}`, { signal });
      if (!res.ok) {
        return {
          kind: opts.kind,
          matched: false,
          imdbId: null,
          tmdbId: null,
          name: null,
          year: null,
          poster: null,
          background: null,
          synopsis: null,
          rating: null,
          genres: [],
          source: "none",
        } satisfies VodCatalogMetadata;
      }
      return (await res.json()) as VodCatalogMetadata;
    },
    enabled,
    staleTime: 86_400_000,
  });
}