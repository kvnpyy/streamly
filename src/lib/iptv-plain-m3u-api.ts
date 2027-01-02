import { isPlainM3uPlaylistCredentials } from "@/lib/iptv-provider-creds";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { NextResponse } from "next/server";

import { bundleSeriesWithIndex, bundleVodWithIndex } from "@/lib/vod-catalog-bundle";

export function rejectPlainM3uForXtreamApi(
  creds: IptvPlaylistCredentials
): NextResponse | null {
  if (!isPlainM3uPlaylistCredentials(creds)) return null;
  return NextResponse.json(
    { error: "This action requires an Xtream server login." },
    { status: 400 }
  );
}

export function emptyVodCatalogResponse() {
  return bundleVodWithIndex([], []);
}

export function emptySeriesCatalogResponse() {
  return bundleSeriesWithIndex([], []);
}