import type { LiveCatalogBundle } from "@/lib/xtream";
import { fetchLiveCatalogForPlaylist } from "@/lib/iptv-playlist-server";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";

const inflight = new Map<string, Promise<LiveCatalogBundle>>();
const abortByKey = new Map<string, AbortController>();

/** One cold HTTP ingest per disk key — shared by verify-after-save and catalog GET. */
export function fetchLiveCatalogForPlaylistDeduped(
  creds: IptvPlaylistCredentials,
  cacheKey: string
): Promise<LiveCatalogBundle> {
  const existing = inflight.get(cacheKey);
  if (existing) return existing;

  const ac = new AbortController();
  abortByKey.set(cacheKey, ac);
  const run = fetchLiveCatalogForPlaylist(creds, { signal: ac.signal }).finally(
    () => {
      abortByKey.delete(cacheKey);
      if (inflight.get(cacheKey) === run) inflight.delete(cacheKey);
    }
  );
  inflight.set(cacheKey, run);
  return run;
}

export function cancelLiveCatalogInflightBuild(cacheKey: string): void {
  abortByKey.get(cacheKey)?.abort();
  abortByKey.delete(cacheKey);
  inflight.delete(cacheKey);
}