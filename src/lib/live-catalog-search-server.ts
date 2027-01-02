import type { TvRegion } from "@/lib/geo-continent";
import { filterStreamsForTvRegion } from "@/lib/live-category-shelf";
import { lookupStreamIdsForCategory } from "@/lib/live-stream-index";
import { sortLiveStreamsBySearchScore } from "@/lib/live-search-rank";
import {
  normalizeSearchText,
  textMatchesSearch,
} from "@/lib/search-normalize";
import type { LiveStream } from "@/lib/xtream-types";
import { looksAdult } from "@/lib/utils";
import type { LiveCatalogBundle } from "@/lib/xtream";
import {
  lookupM3uStreamIdsForCategory,
  materializeM3uLiveStream,
  m3uCatalogStreamCount,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";

export const LIVE_SEARCH_MATCH_LIMIT = 96;
export const LIVE_SEARCH_SCAN_POOL_LIMIT = 480;

/**
 * Query params are omitted on the normal live search request. `Number(null)`
 * is 0, and treating that as a real limit collapsed every search to one channel.
 */
export function resolveLiveSearchLimits(
  matchLimitRaw: string | null,
  scanLimitRaw: string | null
): { matchLimit: number; scanPoolLimit: number } {
  const matchLimit = positiveSearchLimit(
    matchLimitRaw,
    LIVE_SEARCH_MATCH_LIMIT,
    LIVE_SEARCH_MATCH_LIMIT
  );
  const scanPoolLimit = positiveSearchLimit(
    scanLimitRaw,
    LIVE_SEARCH_SCAN_POOL_LIMIT,
    LIVE_SEARCH_SCAN_POOL_LIMIT
  );
  return {
    matchLimit,
    scanPoolLimit: Math.max(matchLimit, scanPoolLimit),
  };
}

function positiveSearchLimit(
  raw: string | null,
  fallback: number,
  max: number
): number {
  if (raw == null || raw.trim() === "") return fallback;
  const n = Number(raw);
  if (!Number.isFinite(n) || n < 1) return fallback;
  return Math.min(max, Math.floor(n));
}

export type LiveCatalogSearchOpts = {
  q: string;
  categoryId?: string | "all";
  tvRegion?: TvRegion;
  matchLimit?: number;
  scanPoolLimit?: number;
  /** Drop adult categories and channels. */
  hideAdult?: boolean;
  /** With categoryId "all": only these categories (Settings -> Category visibility). */
  allowedCategoryIds?: ReadonlySet<string>;
};

export type LiveCatalogSearchResult = {
  matches: LiveStream[];
  /** In-scope channels for client programme-title scans (capped). */
  scanPool: LiveStream[];
  totalInScope: number;
};

function categoryNameById(
  categories: LiveCatalogBundle["categories"]
): Map<string, string> {
  return new Map(
    (categories ?? []).map((c) => [String(c.category_id), c.category_name])
  );
}

function streamInScope(
  stream: LiveStream,
  categoryId: string | "all",
  tvRegion: TvRegion,
  catNames: Map<string, string>
): boolean {
  if (categoryId !== "all" && String(stream.category_id) !== String(categoryId)) {
    return false;
  }
  if (tvRegion === "All") return true;
  const catName = catNames.get(String(stream.category_id)) ?? "";
  return filterStreamsForTvRegion([stream], tvRegion, catName).length > 0;
}

export type CatalogStreamSource = {
  streamById: Map<number, LiveStream> | null;
  m3uColumns: M3uCatalogColumnsV1 | null;
  bundle: LiveCatalogBundle;
};

function lookupCatalogStream(
  source: CatalogStreamSource,
  streamId: number
): LiveStream | undefined {
  if (source.m3uColumns) {
    return materializeM3uLiveStream(source.m3uColumns, streamId) ?? undefined;
  }
  return source.streamById?.get(streamId);
}

export function streamsInScope(
  bundle: LiveCatalogBundle,
  index: Record<string, number[]>,
  streamSource: CatalogStreamSource | Map<number, LiveStream>,
  categoryId: string | "all",
  tvRegion: TvRegion,
  allowedCategoryIds?: ReadonlySet<string>
): LiveStream[] {
  const source: CatalogStreamSource = streamSource instanceof Map
    ? { streamById: streamSource, m3uColumns: null, bundle }
    : streamSource;
  const catNames = categoryNameById(bundle.categories);

  if (categoryId !== "all") {
    const ids = source.m3uColumns
      ? lookupM3uStreamIdsForCategory(source.m3uColumns, String(categoryId))
      : (lookupStreamIdsForCategory(index, String(categoryId)) ?? []);
    const out: LiveStream[] = [];
    for (const id of ids) {
      const s = lookupCatalogStream(source, id);
      if (!s) continue;
      if (!streamInScope(s, categoryId, tvRegion, catNames)) continue;
      out.push(s);
    }
    return out;
  }

  if (
    tvRegion !== "All" &&
    (source.m3uColumns || (index && Object.keys(index).length > 0))
  ) {
    const out: LiveStream[] = [];
    const seen = new Set<number>();
    for (const cat of bundle.categories ?? []) {
      const catId = String(cat.category_id);
      if (allowedCategoryIds && !allowedCategoryIds.has(catId)) continue;
      const ids = source.m3uColumns
        ? lookupM3uStreamIdsForCategory(source.m3uColumns, catId)
        : (lookupStreamIdsForCategory(index, catId) ?? []);
      for (const id of ids) {
        if (seen.has(id)) continue;
        const s = lookupCatalogStream(source, id);
        if (!s) continue;
        if (!streamInScope(s, "all", tvRegion, catNames)) continue;
        seen.add(id);
        out.push(s);
      }
    }
    return out;
  }

  if (bundle.streams.length > 0) {
    const everything = bundle.streams;
    if (!allowedCategoryIds) return everything;
    return everything.filter((s) =>
      allowedCategoryIds.has(String(s.category_id))
    );
  }

  const out: LiveStream[] = [];
  if (source.m3uColumns) {
    const n = m3uCatalogStreamCount(source.m3uColumns);
    for (let i = 0; i < n; i++) {
      const id = i + 1;
      const s = lookupCatalogStream(source, id);
      if (!s) continue;
      if (allowedCategoryIds && !allowedCategoryIds.has(String(s.category_id))) {
        continue;
      }
      out.push(s);
    }
    return out;
  }
  for (const ids of Object.values(index)) {
    if (!ids?.length) continue;
    for (const id of ids) {
      const s = lookupCatalogStream(source, id);
      if (!s) continue;
      if (allowedCategoryIds && !allowedCategoryIds.has(String(s.category_id))) {
        continue;
      }
      out.push(s);
    }
  }
  return out;
}

/**
 * Full-catalog live channel name search on the server — avoids the 240-row
 * channel sample that left most providers with zero matches.
 */
export function searchLiveCatalog(
  bundle: LiveCatalogBundle,
  index: Record<string, number[]>,
  streamSource: CatalogStreamSource | Map<number, LiveStream>,
  opts: LiveCatalogSearchOpts
): LiveCatalogSearchResult {
  const needle = normalizeSearchText(opts.q);
  if (!needle) {
    return { matches: [], scanPool: [], totalInScope: 0 };
  }

  const categoryId = opts.categoryId ?? "all";
  const tvRegion = opts.tvRegion ?? "All";
  const matchLimit = Math.max(1, opts.matchLimit ?? LIVE_SEARCH_MATCH_LIMIT);
  const scanPoolLimit = Math.max(
    matchLimit,
    opts.scanPoolLimit ?? LIVE_SEARCH_SCAN_POOL_LIMIT
  );

  const catNames = categoryNameById(bundle.categories);
  const inScope = streamsInScope(
    bundle,
    index,
    streamSource,
    categoryId,
    tvRegion,
    opts.allowedCategoryIds
  ).filter((stream) => {
    if (!opts.hideAdult) return true;
    return !looksAdult({
      category_name: catNames.get(String(stream.category_id)),
      name: stream.name,
      is_adult: stream.is_adult,
    });
  });

  const nameHits: LiveStream[] = [];
  for (const s of inScope) {
    if (textMatchesSearch(s.name, needle)) nameHits.push(s);
  }
  const matches = sortLiveStreamsBySearchScore(nameHits, needle).slice(
    0,
    matchLimit
  );

  /** Prefer name hits first so EPG enrichment targets likely channels. */
  const scanPool: LiveStream[] = [];
  const seen = new Set<number>();
  for (const s of matches) {
    if (scanPool.length >= scanPoolLimit) break;
    scanPool.push(s);
    seen.add(s.stream_id);
  }
  for (const s of inScope) {
    if (scanPool.length >= scanPoolLimit) break;
    if (seen.has(s.stream_id)) continue;
    scanPool.push(s);
    seen.add(s.stream_id);
  }

  return {
    matches,
    scanPool,
    totalInScope: inScope.length,
  };
}
