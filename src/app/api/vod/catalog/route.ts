import { xtreamCatalogCacheControlHeader } from "@/lib/xtream-catalog-cache";
import { slimVodCatalogBody } from "@/lib/slim-vod-catalog";
import {
  getCachedVodCatalogEntry,
  vodCatalogBundleFull,
} from "@/lib/vod-catalog-server-cache";
import { NextRequest, NextResponse } from "next/server";
import { emptyVodCatalogResponse } from "@/lib/iptv-plain-m3u-api";
import { requireIptvCredsFromRequest } from "@/lib/iptv-request-creds";
import { isPlainM3uPlaylistCredentials } from "@/lib/iptv-provider-creds";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const credsOrRes = requireIptvCredsFromRequest(req);
  if (credsOrRes instanceof NextResponse) return credsOrRes;
  const creds = credsOrRes;

  const slim =
    req.headers.get("x-vod-catalog-slim") === "1" ||
    req.nextUrl.searchParams.get("slim") === "1";

  if (isPlainM3uPlaylistCredentials(creds)) {
    const body = slim
      ? slimVodCatalogBody(emptyVodCatalogResponse())
      : emptyVodCatalogResponse();
    return NextResponse.json(body, {
      headers: {
        "Cache-Control": xtreamCatalogCacheControlHeader(),
        "X-Vod-Catalog-Source": "m3u-empty",
      },
    });
  }

  try {
    const entry = await getCachedVodCatalogEntry(creds);
    const bundle = slim ? entry.bundle : vodCatalogBundleFull(entry);
    const body = slim ? slimVodCatalogBody(bundle) : bundle;
    return NextResponse.json(body, {
      headers: {
        "Cache-Control": xtreamCatalogCacheControlHeader(),
        "X-Vod-Catalog-Source": "cache",
      },
    });
  } catch (e) {
    const aborted = e instanceof DOMException && e.name === "AbortError";
    if (aborted) {
      return NextResponse.json({ error: "Aborted" }, { status: 499 });
    }
    return NextResponse.json(
      { error: "Could not build the movie catalog from your IPTV server." },
      { status: 502 }
    );
  }
}
