import type { LiveCatalogCacheEntry } from "@/lib/live-catalog-server-cache";
import { buildLiveCategoryCounts } from "@/lib/live-category-counts";
import { buildStreamIdsByCategory } from "@/lib/live-stream-index";
import type { LiveCatalogBundle } from "@/lib/xtream";
import { MAX_LIVE_CATALOG_STREAMS } from "@/lib/xtream-live-catalog";

function countByCategoryFromEntry(
  entry: LiveCatalogCacheEntry
): Record<string, number> {
  const direct = entry.bundle.countByCategoryId;
  if (direct && Object.keys(direct).length > 0) return direct;
  const out: Record<string, number> = {};
  for (const [catId, ids] of Object.entries(entry.index)) {
    out[catId] = ids?.length ?? 0;
  }
  return out;
}

/** JSON-safe live catalog body — never ships {@link m3uColumns} or per-category id arrays. */
export function liveCatalogClientJsonBody(
  entry: LiveCatalogCacheEntry,
  opts?: { slim?: boolean }
): LiveCatalogBundle {
  const countByCategoryId = countByCategoryFromEntry(entry);
  if (entry.m3uColumns || opts?.slim) {
    return {
      categories: entry.bundle.categories,
      countByCategoryId,
      streams: [],
    };
  }
  const streams = entry.bundle.streams;
  if (streams.length <= MAX_LIVE_CATALOG_STREAMS) {
    return {
      categories: entry.bundle.categories,
      countByCategoryId,
      streams,
      streamIdsByCategory: entry.index,
    };
  }
  const capped = streams.slice(0, MAX_LIVE_CATALOG_STREAMS);
  const allowed = new Set(entry.bundle.categories.map((c) => String(c.category_id)));
  return {
    categories: entry.bundle.categories,
    streams: capped,
    countByCategoryId: buildLiveCategoryCounts(capped, {
      hideAdult: false,
      parentalUnlocked: true,
      allowedCatIds: allowed,
    }),
    streamIdsByCategory: buildStreamIdsByCategory(capped),
  };
}