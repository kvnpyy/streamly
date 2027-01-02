import { getCachedLiveCatalogEntry } from "@/lib/live-catalog-server-cache";
import { liveCatalogClientJsonBody } from "@/lib/live-catalog-api-payload";
import { xtreamCatalogCacheControlHeader } from "@/lib/xtream-catalog-cache";
import { expandLiveCatalogBundleForClient } from "@/lib/m3u-playlist-client-expand";
import { NextRequest, NextResponse } from "next/server";
import { requireIptvCredsFromRequest } from "@/lib/iptv-request-creds";
import { writeHeapSnapshot } from "node:v8";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * One-shot live catalogue: categories + merged streams, normalized on the VPS.
 * Uses stale disk + in-memory cache when upstream is slow or unavailable.
 */
export async function GET(req: NextRequest) {
  const credsOrRes = requireIptvCredsFromRequest(req);
  if (credsOrRes instanceof NextResponse) return credsOrRes;
  const creds = credsOrRes;

  const slim = req.headers.get("x-live-catalog-slim") === "1";

  try {
    const entry = await getCachedLiveCatalogEntry(creds);
    if (process.env.STREAM_M3U_HEAP_SNAPSHOT === "1") {
      writeHeapSnapshot(
        `.cache/m3u-heap/next-catalog-cold-${Date.now()}.heapsnapshot`
      );
    }
    const body = expandLiveCatalogBundleForClient(
      liveCatalogClientJsonBody(entry, { slim })
    );
    return NextResponse.json(body, {
      headers: {
        "Cache-Control": xtreamCatalogCacheControlHeader(),
        "X-Live-Catalog-Source": "cache",
      },
    });
  } catch (e) {
    const aborted =
      e instanceof DOMException && e.name === "AbortError";
    if (aborted) {
      return NextResponse.json({ error: "Aborted" }, { status: 499 });
    }
    return NextResponse.json(
      {
        error:
          "Could not build the live channel list from your IPTV server. Try again in a moment.",
      },
      { status: 502 }
    );
  }
}
