import { browseAccountKey } from "@/lib/browse-account-key";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import type { QueryClient } from "@tanstack/react-query";

export const CATALOG_STALE_MS = 1000 * 60 * 15;

function catalogAccountToken(c: IptvPlaylistCredentials): string {
  return browseAccountKey(c);
}

export const catalogKeys = {
  live: (c: IptvPlaylistCredentials) =>
    ["live-catalog", catalogAccountToken(c)] as const,
  liveLegacy: (c: IptvPlaylistCredentials) =>
    ["live", catalogAccountToken(c), "all"] as const,
  vod: (c: IptvPlaylistCredentials) =>
    ["vod", catalogAccountToken(c), "all"] as const,
  vodCatalog: (c: IptvPlaylistCredentials) =>
    ["vod-catalog", catalogAccountToken(c)] as const,
  vodCats: (c: IptvPlaylistCredentials) =>
    ["vod-cats", catalogAccountToken(c)] as const,
  series: (c: IptvPlaylistCredentials) =>
    ["series", catalogAccountToken(c), "all"] as const,
  seriesCatalog: (c: IptvPlaylistCredentials) =>
    ["series-catalog", catalogAccountToken(c)] as const,
  seriesCats: (c: IptvPlaylistCredentials) =>
    ["series-cats", catalogAccountToken(c)] as const,
};

/** Invalidate browse caches after playlist switch — not the entire RQ tree. */
export function invalidateBrowseCatalogs(
  qc: QueryClient,
  creds: IptvPlaylistCredentials
): Promise<void> {
  const token = catalogAccountToken(creds);
  return qc.invalidateQueries({
    predicate: (q) => {
      const k = q.queryKey;
      if (!Array.isArray(k) || k.length < 2) return false;
      if (k[1] !== token) return false;
      const head = k[0];
      return (
        head === "live-catalog" ||
        head === "live" ||
        head === "live-cats" ||
        head === "vod" ||
        head === "vod-cats" ||
        head === "vod-catalog" ||
        head === "series" ||
        head === "series-cats" ||
        head === "series-catalog"
      );
    },
  });
}