import "server-only";

import { sortCategoriesForTrendingScan } from "@/lib/discovery/live-trending-categories";
import {
  filterStreamsForTvRegion,
} from "@/lib/live-category-shelf";
import { getShelfCategoriesForRegion } from "@/lib/live-catalog-shelf-category-cache";
import { materializeLiveCatalogStreams } from "@/lib/live-catalog-stream-map";
import type { M3uCatalogColumnsV1 } from "@/lib/m3u-compact-catalog";
import { lookupM3uStreamIdsForCategory } from "@/lib/m3u-compact-catalog";
import { lookupStreamIdsForCategory } from "@/lib/live-stream-index";
import type { TvRegion } from "@/lib/geo-continent";
import type { LiveStream, XtreamCredentials } from "@/lib/xtream-types";
import { liveCatalogDiskKey } from "@/lib/xtream-catalog-disk-cache";
import type { LiveCatalogBundle } from "@/lib/xtream";

const DEFAULT_MAX_CATEGORIES = 24;
const DEFAULT_PER_CATEGORY = 4;

/**
 * Sample live channels for a TV region (sports/entertainment categories first).
 * Avoids `idsForAll` walk order which often surfaces AU/EU rows before US.
 */
export function collectRegionalChannelSample(
  creds: XtreamCredentials,
  tvRegion: TvRegion,
  bundle: LiveCatalogBundle,
  index: Record<string, number[]>,
  streamSource: {
    streamById: Map<number, LiveStream> | null;
    m3uColumns: M3uCatalogColumnsV1 | null;
    bundle: LiveCatalogBundle;
  },
  limit: number,
  opts?: {
    maxCategories?: number;
    perCategory?: number;
    /** Only sample these category ids (Settings -> Category visibility). */
    allowedCategoryIds?: ReadonlySet<string>;
  }
): LiveStream[] {
  const hasIndex = index && Object.keys(index).length > 0;
  if (tvRegion === "All" || (!hasIndex && !streamSource.m3uColumns)) {
    return [];
  }

  const maxCategories = opts?.maxCategories ?? DEFAULT_MAX_CATEGORIES;
  const perCategory = opts?.perCategory ?? DEFAULT_PER_CATEGORY;
  const diskKey = liveCatalogDiskKey(creds);
  const counts = bundle.countByCategoryId ?? {};
  const allowed = opts?.allowedCategoryIds;
  const categories = sortCategoriesForTrendingScan(
    getShelfCategoriesForRegion(
      diskKey,
      tvRegion,
      bundle.categories,
      counts,
      index
    ).filter((c) => !allowed || allowed.has(String(c.category_id)))
  );

  const seen = new Set<number>();
  const out: LiveStream[] = [];

  for (const cat of categories.slice(0, maxCategories)) {
    const catId = String(cat.category_id);
    const ids = streamSource.m3uColumns
      ? lookupM3uStreamIdsForCategory(streamSource.m3uColumns, catId)
      : (lookupStreamIdsForCategory(index, catId) ?? []);
    const streams = materializeLiveCatalogStreams(
      streamSource,
      ids,
      perCategory * 2
    );
    const filtered = filterStreamsForTvRegion(
      streams,
      tvRegion,
      cat.category_name
    );
    for (const s of filtered.slice(0, perCategory)) {
      if (seen.has(s.stream_id)) continue;
      seen.add(s.stream_id);
      out.push(s);
      if (out.length >= limit) return out;
    }
  }

  return out;
}
