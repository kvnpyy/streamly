import {
  getCachedLiveCatalogEntry,
  liveCatalogBundleView,
} from "@/lib/live-catalog-server-cache";
import { xtreamCatalogCacheControlHeader } from "@/lib/xtream-catalog-cache";
import type { LiveCatalogBundle } from "@/lib/xtream";
import { expandLiveCatalogBundleForClient } from "@/lib/m3u-playlist-client-expand";
import { buildLiveCategoryCounts } from "@/lib/live-category-counts";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
import { MAX_LIVE_CATALOG_STREAMS } from "@/lib/xtream-live-catalog";
import { NextRequest, NextResponse } from "next/server";
import { requireIptvCredsFromRequest } from "@/lib/iptv-request-creds";

function slimCatalogBody(bundle: LiveCatalogBundle) {
  const counts =
    bundle.countByCategoryId ??
    (bundle.streamIdsByCategory
      ? Object.fromEntries(
          Object.entries(bundle.streamIdsByCategory).map(([k, ids]) => [
            k,
            ids?.length ?? 0,
          ])
        )
      : {});
  return {
    categories: bundle.categories,
    countByCategoryId: counts,
    streams: [],
  };
}

/**
 * The VPS keeps the whole provider list, but a full (non-slim) response is parsed
 * in the browser, so it keeps the old browser-sized cap. Counts and the index are
 * rebuilt from the same rows so they never point at channels that were left out.
 */
function browserSizedBody(bundle: LiveCatalogBundle): LiveCatalogBundle {
  if (bundle.m3uColumns || bundle.streams.length <= MAX_LIVE_CATALOG_STREAMS) {
    return bundle;
  }
  const streams = bundle.streams.slice(0, MAX_LIVE_CATALOG_STREAMS);
  const allowed = new Set(bundle.categories.map((c) => String(c.category_id)));
  return {
    categories: bundle.categories,
    streams,
    countByCategoryId: buildLiveCategoryCounts(streams, {
      hideAdult: false,
      parentalUnlocked: true,
      allowedCatIds: allowed,
    }),
    streamIdsByCategory: buildStreamIdsByCategory(streams),
  };
}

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
    const bundle = liveCatalogBundleView(entry);
    const body = expandLiveCatalogBundleForClient(
      slim ? slimCatalogBody(bundle) : browserSizedBody(bundle)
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
