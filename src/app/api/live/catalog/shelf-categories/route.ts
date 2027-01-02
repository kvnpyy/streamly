import { getShelfCategoriesForRegion } from "@/lib/live-catalog-shelf-category-cache";
import type { TvRegion } from "@/lib/geo-continent";
import {
  catalogStreamLookup,
  getCachedLiveCatalogEntry,
} from "@/lib/live-catalog-server-cache";
import { liveCatalogDiskKey } from "@/lib/xtream-catalog-disk-cache";
import type { Category } from "@/lib/xtream-types";
import { NextRequest, NextResponse } from "next/server";
import { requireIptvCredsFromRequest } from "@/lib/iptv-request-creds";
import { parseLiveVisibilityParam, LIVE_VISIBILITY_PARAM } from "@/lib/live-visibility-scope";
import { looksAdult } from "@/lib/utils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_LIMIT = 64;

/**
 * Paginated IPTV categories for Live TV shelf browse (region + non-empty only).
 * Avoids scanning the full category list in the browser.
 */
export async function GET(req: NextRequest) {
  const credsOrRes = requireIptvCredsFromRequest(req);
  if (credsOrRes instanceof NextResponse) return credsOrRes;
  const creds = credsOrRes;

  const region = (req.nextUrl.searchParams.get("region")?.trim() ||
    "All") as TvRegion;
  const offsetRaw = Number(req.nextUrl.searchParams.get("offset"));
  const limitRaw = Number(req.nextUrl.searchParams.get("limit"));
  const offset = Math.max(0, Number.isFinite(offsetRaw) ? offsetRaw : 0);
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 32)
  );
  const hideAdult = req.nextUrl.searchParams.get("safe") === "1";
  const visible = parseLiveVisibilityParam(
    req.nextUrl.searchParams.get(LIVE_VISIBILITY_PARAM)
  );

  try {
    const entry = await getCachedLiveCatalogEntry(creds);
    const { bundle, index } = entry;
    const streamById = catalogStreamLookup(entry);
    const counts = bundle.countByCategoryId ?? {};
    const filtered = getShelfCategoriesForRegion(
      liveCatalogDiskKey(creds),
      region,
      bundle.categories,
      counts,
      index,
      (id) => streamById.get(id),
      { hideAdult }
    ).filter(
      (category) =>
        (!visible || visible.has(String(category.category_id))) &&
        (!hideAdult || !looksAdult({ category_name: category.category_name }))
    );

    const page = filtered.slice(offset, offset + limit);
    const nextOffset = offset + page.length;
    const hasMore = nextOffset < filtered.length;

    return NextResponse.json({
      categories: page,
      nextOffset,
      hasMore,
    });
  } catch {
    return NextResponse.json(
      { error: "Could not load shelf categories." },
      { status: 502 }
    );
  }
}
