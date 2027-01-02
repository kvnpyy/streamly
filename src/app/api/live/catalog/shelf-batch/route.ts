import {
  categoryPassesRegionGate,
  collectRegionalShelfPreview,
} from "@/lib/live-category-shelf";
import type { TvRegion } from "@/lib/geo-continent";
import { formatCategoryLabel } from "@/lib/category-label";
import { getShelfCategoriesForRegion } from "@/lib/live-catalog-shelf-category-cache";
import {
  catalogStreamLookup,
  getCachedLiveCatalogEntry,
  streamIdsForCatalogCategory,
} from "@/lib/live-catalog-server-cache";
import { liveCatalogDiskKey } from "@/lib/xtream-catalog-disk-cache";
import { NextRequest, NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MAX_COUNT = 24;
const MAX_PER_SHELF = 12;

import type { ShelfBatchItem } from "@/lib/live-catalog-shelf-batch";
import { requireIptvCredsFromRequest } from "@/lib/iptv-request-creds";
import { parseLiveVisibilityParam, LIVE_VISIBILITY_PARAM } from "@/lib/live-visibility-scope";
import { looksAdult } from "@/lib/utils";

/**
 * One request per "Show more" — next category page + shelf previews.
 * Uses a single in-memory catalog load (no double disk parse).
 */
export async function GET(req: NextRequest) {
  const credsOrRes = requireIptvCredsFromRequest(req);
  if (credsOrRes instanceof NextResponse) return credsOrRes;
  const creds = credsOrRes;

  const region = (req.nextUrl.searchParams.get("region")?.trim() ||
    "All") as TvRegion;
  const offsetRaw = Number(req.nextUrl.searchParams.get("offset"));
  const countRaw = Number(req.nextUrl.searchParams.get("count"));
  const limitRaw = Number(req.nextUrl.searchParams.get("limit"));
  const offset = Math.max(0, Number.isFinite(offsetRaw) ? offsetRaw : 0);
  const count = Math.min(
    MAX_COUNT,
    Math.max(1, Number.isFinite(countRaw) ? countRaw : 4)
  );
  const limit = Math.min(
    MAX_PER_SHELF,
    Math.max(1, Number.isFinite(limitRaw) ? limitRaw : 7)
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
    const diskKey = liveCatalogDiskKey(creds);
    const filtered = getShelfCategoriesForRegion(
      diskKey,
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

    const page = filtered.slice(offset, offset + count);
    const shelves: ShelfBatchItem[] = [];

    for (const category of page) {
      const catId = String(category.category_id);
      if (!categoryPassesRegionGate(category.category_name, region)) continue;

      const ids = streamIdsForCatalogCategory(entry, catId);
      if (!ids.length) continue;

      const preview = collectRegionalShelfPreview(
        ids,
        (id) => streamById.get(id),
        category.category_name,
        region,
        limit
      ).filter(
        (stream) =>
          !hideAdult ||
          !looksAdult({
            category_name: category.category_name,
            name: stream.name,
            is_adult: stream.is_adult,
          })
      );
      if (preview.length === 0) continue;

      const total =
        counts[catId] ?? counts[String(Number(catId))] ?? ids.length;
      shelves.push({
        id: catId,
        title: formatCategoryLabel(category.category_name),
        preview,
        total,
      });
    }

    const nextOffset = offset + page.length;
    return NextResponse.json({
      shelves,
      nextOffset,
      hasMore: nextOffset < filtered.length,
      totalCategories: filtered.length,
    });
  } catch (err) {
    console.error("[live/shelf-batch]", err);
    return NextResponse.json({
      shelves: [],
      nextOffset: offset,
      hasMore: false,
      totalCategories: 0,
      catalogUnavailable: true,
    });
  }
}
