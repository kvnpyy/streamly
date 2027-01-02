import { parseTvRegion } from "@/lib/geo-continent";
import { filterStreamsForTvRegion } from "@/lib/live-category-shelf";
import {
  getCachedLiveCatalogEntry,
  materializeCachedStreams,
  streamIdsForCatalogAll,
  streamIdsForCatalogCategory,
} from "@/lib/live-catalog-server-cache";
import { collectRegionalChannelSample } from "@/lib/live-regional-channel-sample";
import { LIVE_GUIDE_MAX_CHANNELS, LIVE_LIST_MAX_CHANNELS } from "@/lib/live-guide-limits";
import { NextRequest, NextResponse } from "next/server";
import { requireIptvCredsFromRequest } from "@/lib/iptv-request-creds";
import {
  LIVE_VISIBILITY_PARAM,
  parseLiveVisibilityParam,
} from "@/lib/live-visibility-scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_LIMIT = LIVE_LIST_MAX_CHANNELS;

/**
 * Returns at most `limit` channel rows for one category (or explicit stream ids).
 * Full catalog stays on the server — the browser never walks 50k+ streams.
 */
export async function GET(req: NextRequest) {
  const credsOrRes = requireIptvCredsFromRequest(req);
  if (credsOrRes instanceof NextResponse) return credsOrRes;
  const creds = credsOrRes;

  const limitRaw = Number(req.nextUrl.searchParams.get("limit"));
  const limit = Math.min(
    MAX_LIMIT,
    Math.max(1, Number.isFinite(limitRaw) ? limitRaw : LIVE_GUIDE_MAX_CHANNELS)
  );
  const idsParam = req.nextUrl.searchParams.get("ids")?.trim();
  const categoryId = req.nextUrl.searchParams.get("categoryId")?.trim() || "all";
  const tvRegion = parseTvRegion(req.nextUrl.searchParams.get("region"));
  // Only the "All" list honours Settings -> Category visibility.
  const visible =
    categoryId === "all"
      ? parseLiveVisibilityParam(req.nextUrl.searchParams.get(LIVE_VISIBILITY_PARAM))
      : undefined;

  try {
    const entry = await getCachedLiveCatalogEntry(creds);
    const { bundle, index } = entry;
    const hasCategoryIndex =
      index && Object.keys(index).length > 0;

    if (idsParam) {
      const ids = idsParam
        .split(",")
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isFinite(n) && n > 0);
      return NextResponse.json({
        streams: materializeCachedStreams(entry, ids, limit),
      });
    }

    if (categoryId === "all" && tvRegion !== "All" && (hasCategoryIndex || entry.m3uColumns)) {
      const regional = collectRegionalChannelSample(
        creds,
        tvRegion,
        bundle,
        index,
        entry,
        limit,
        { allowedCategoryIds: visible }
      );
      return NextResponse.json({ streams: regional });
    }

    const ids =
      categoryId === "all"
        ? streamIdsForCatalogAll(entry, limit, visible)
        : streamIdsForCatalogCategory(entry, categoryId);

    let streams = materializeCachedStreams(entry, ids, limit);

    if (categoryId !== "all" && tvRegion !== "All") {
      const categoryName =
        bundle.categories.find((c) => String(c.category_id) === categoryId)
          ?.category_name ?? "";
      streams = filterStreamsForTvRegion(streams, tvRegion, categoryName).slice(
        0,
        limit
      );
    }

    return NextResponse.json({ streams });
  } catch {
    return NextResponse.json(
      { error: "Could not load channels for this category." },
      { status: 502 }
    );
  }
}
