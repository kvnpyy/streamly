import "server-only";

import {
  assembleTrendingOnTvShelf,
  LIVE_TRENDING_ON_TV_MAX_SCAN,
  mergeTmdbTrendingLists,
} from "@/lib/discovery/live-trending-on-tv";
import { sortCategoriesForTrendingScan } from "@/lib/discovery/live-trending-categories";
import { pickLiveDiscoveryCandidateIds } from "@/lib/discovery/live-candidates";
import type { StreamEpgSnapshot } from "@/lib/discovery/live-epg";
import type { ScoredLiveEntry } from "@/lib/discovery/live-scoring";
import { resolveTmdbCountry } from "@/lib/discovery/tmdb-region";
import {
  readTmdbTrendingFromDb,
  syncTmdbTrendingToDb,
} from "@/lib/discovery/tmdb-sync";
import {
  dropEndedSnapshots,
  filterTrendingEpgHints,
  filterTrendingStreams,
  mergeEpgHintsIntoSnapshots,
  nonAdultCategoryIdSet,
  streamAllowedInTrendingScope,
  type TrendingEpgTitleHint,
  type TrendingScopeOpts,
  trendingResponseCacheKeySuffix,
} from "@/lib/discovery/trending-on-tv-filters";
import {
  shouldServeTrendingResponseCache,
  type TrendingResponseCacheEntry,
} from "@/lib/discovery/trending-on-tv-cache";
import { fetchNowPlayingTitleForChannel } from "@/lib/epg-server-short";
import {
  getBulkServerEpgEntries,
  hydrateServerEpgCache,
  setServerEpgTitlesBatch,
} from "@/lib/epg-server-title-cache";
import { filterStreamsForTvRegion } from "@/lib/live-category-shelf";
import { getShelfCategoriesForRegion } from "@/lib/live-catalog-shelf-category-cache";
import {
  catalogStreamLookup,
  getCachedLiveCatalogEntry,
  type LiveCatalogCacheEntry,
} from "@/lib/live-catalog-server-cache";
import { materializeLiveCatalogStreams } from "@/lib/live-catalog-stream-map";
import { collectRegionalChannelSample } from "@/lib/live-regional-channel-sample";
import { streamIdsForCatalogCategory } from "@/lib/live-catalog-server-cache";
import { liveCatalogDiskKey } from "@/lib/xtream-catalog-disk-cache";
import type { TvRegion } from "@/lib/geo-continent";
import type { LiveStream, XtreamCredentials } from "@/lib/xtream-types";

const EPG_CONCURRENCY = 8;
const MAX_CATEGORIES_SAMPLE = 20;
const CHANNELS_PER_CATEGORY = 8;
/** Cap provider EPG fetches per request (serverless time limits). */
const MAX_EPG_FETCH_PER_REQUEST = 28;
/** Channels from browser EPG cache — primary source for trending after shelf browse. */
const MAX_HINT_STREAMS = 120;

export type { TrendingEpgTitleHint as EpgTitleHint };

const responseCache = new Map<string, TrendingResponseCacheEntry>();

function responseKey(
  creds: XtreamCredentials,
  tvRegion: TvRegion,
  tmdbCountry: string,
  scope: TrendingScopeOpts
): string {
  return `${creds.server}|${creds.username}|${tvRegion}|${tmdbCountry}|${trendingResponseCacheKeySuffix(scope)}`;
}

/** Test helper — clear in-process shelf cache between cases. */
export function clearTrendingOnTvResponseCacheForTests(): void {
  responseCache.clear();
}

function collectRegionalStreams(
  creds: XtreamCredentials,
  tvRegion: TvRegion,
  bundle: LiveCatalogCacheEntry["bundle"],
  index: LiveCatalogCacheEntry["index"],
  streamSource: LiveCatalogCacheEntry,
  scope: TrendingScopeOpts
): LiveStream[] {
  const categoryRows = bundle.categories.map((c) => ({
    category_id: c.category_id,
    category_name: c.category_name,
  }));

  if (tvRegion !== "All") {
    const regional = collectRegionalChannelSample(
      creds,
      tvRegion,
      bundle,
      index,
      streamSource,
      LIVE_TRENDING_ON_TV_MAX_SCAN,
      {
        maxCategories: MAX_CATEGORIES_SAMPLE,
        perCategory: CHANNELS_PER_CATEGORY,
        allowedCategoryIds: scope.allowedCategoryIds,
      }
    );
    const filtered = filterTrendingStreams(regional, categoryRows, scope);
    if (filtered.length > 0) return filtered;
  }

  const diskKey = liveCatalogDiskKey(creds);
  const counts = bundle.countByCategoryId ?? {};
  let categories = sortCategoriesForTrendingScan(
    getShelfCategoriesForRegion(
      diskKey,
      tvRegion,
      bundle.categories,
      counts,
      index
    )
  );
  if (scope.allowedCategoryIds) {
    categories = categories.filter((c) =>
      scope.allowedCategoryIds!.has(String(c.category_id))
    );
  }
  if (scope.hideAdult && !scope.parentalUnlocked) {
    const allowedCats = nonAdultCategoryIdSet(
      categoryRows,
      scope.allowedCategoryIds
    );
    categories = categories.filter((c) =>
      allowedCats.has(String(c.category_id))
    );
  }

  const seen = new Set<number>();
  const out: LiveStream[] = [];

  for (const cat of categories.slice(0, MAX_CATEGORIES_SAMPLE)) {
    const catId = String(cat.category_id);
    const ids = streamIdsForCatalogCategory(streamSource, catId);
    const streams = materializeLiveCatalogStreams(
      streamSource,
      ids,
      CHANNELS_PER_CATEGORY
    );
    const filtered = filterTrendingStreams(
      filterStreamsForTvRegion(streams, tvRegion, cat.category_name),
      categoryRows,
      scope
    );
    for (const s of filtered.slice(0, CHANNELS_PER_CATEGORY)) {
      if (seen.has(s.stream_id)) continue;
      seen.add(s.stream_id);
      out.push(s);
      if (out.length >= LIVE_TRENDING_ON_TV_MAX_SCAN) return out;
    }
  }

  return out;
}

function filterEpgHintsForRegion(
  hints: TrendingEpgTitleHint[],
  tvRegion: TvRegion,
  streamById: Map<number, LiveStream>,
  categories: { category_id: string; category_name: string }[],
  scope: TrendingScopeOpts
): TrendingEpgTitleHint[] {
  const scoped = filterTrendingEpgHints(hints, streamById, categories, scope);
  if (tvRegion === "All") return scoped;
  return scoped.filter(({ streamId }) => {
    const stream = streamById.get(streamId);
    if (!stream) return false;
    const catName =
      categories.find((c) => String(c.category_id) === String(stream.category_id))
        ?.category_name ?? "";
    return filterStreamsForTvRegion([stream], tvRegion, catName).length > 0;
  });
}

function mergeChannelsWithHints(
  regional: LiveStream[],
  hints: TrendingEpgTitleHint[],
  streamById: Map<number, LiveStream>,
  tvRegion: TvRegion,
  categories: { category_id: string; category_name: string }[],
  scope: TrendingScopeOpts
): LiveStream[] {
  const byId = new Map(regional.map((c) => [c.stream_id, c]));
  for (const { streamId } of hints.slice(0, MAX_HINT_STREAMS)) {
    const s = streamById.get(streamId);
    if (!s || !streamAllowed(s, categories, scope, tvRegion)) continue;
    byId.set(streamId, s);
  }
  return filterTrendingStreams([...byId.values()], categories, scope);
}

function streamAllowed(
  stream: LiveStream,
  categories: { category_id: string; category_name: string }[],
  scope: TrendingScopeOpts,
  tvRegion: TvRegion
): boolean {
  const catName =
    categories.find((c) => String(c.category_id) === String(stream.category_id))
      ?.category_name ?? "";
  if (
    tvRegion !== "All" &&
    filterStreamsForTvRegion([stream], tvRegion, catName).length === 0
  ) {
    return false;
  }
  return streamAllowedInTrendingScope(stream, categories, scope);
}

function categoryNameForStream(
  stream: LiveStream,
  categories: { category_id: string; category_name: string }[]
): string | undefined {
  const sid = String(stream.category_id);
  return categories.find((c) => String(c.category_id) === sid)?.category_name;
}

async function fillEpgSnapshots(
  creds: XtreamCredentials,
  candidateIds: number[],
  snapshots: Map<number, StreamEpgSnapshot>,
  channelById: Map<number, LiveStream>,
  categories: { category_id: string; category_name: string }[]
): Promise<void> {
  const cached = getBulkServerEpgEntries(creds, candidateIds);
  const nowSec = Math.floor(Date.now() / 1000);
  for (const [streamId, entry] of cached) {
    snapshots.set(streamId, {
      nowTitle: entry.title,
      nowEndSec: entry.endSec,
    });
  }
  dropEndedSnapshots(snapshots, nowSec);

  const missing = candidateIds
    .filter((id) => !snapshots.has(id))
    .slice(0, MAX_EPG_FETCH_PER_REQUEST);
  for (let i = 0; i < missing.length; i += EPG_CONCURRENCY) {
    const slice = missing.slice(i, i + EPG_CONCURRENCY);
    await Promise.all(
      slice.map(async (streamId) => {
        const channel = channelById.get(streamId);
        if (!channel) return;
        const title = await fetchNowPlayingTitleForChannel(
          creds,
          channel,
          categoryNameForStream(channel, categories)
        );
        if (title) snapshots.set(streamId, { nowTitle: title });
      })
    );
  }
  dropEndedSnapshots(snapshots, nowSec);
}

export type TrendingOnTvServerOpts = {
  priorityStreamIds?: number[];
  epgHints?: TrendingEpgTitleHint[];
  allowedCategoryIds?: ReadonlySet<string>;
  hideAdult?: boolean;
  parentalUnlocked?: boolean;
};

export type TrendingOnTvServerResult = {
  items: ScoredLiveEntry[];
  tmdbCountry: string;
  cached: boolean;
};

export async function buildTrendingOnTvForAccount(
  creds: XtreamCredentials,
  tvRegion: TvRegion,
  opts?: TrendingOnTvServerOpts
): Promise<TrendingOnTvServerResult> {
  const scope: TrendingScopeOpts = {
    allowedCategoryIds: opts?.allowedCategoryIds,
    hideAdult: opts?.hideAdult ?? false,
    parentalUnlocked: opts?.parentalUnlocked ?? false,
  };
  const tmdbCountry = resolveTmdbCountry({ tvRegion });
  const rawHints = opts?.epgHints ?? [];
  const rKey = responseKey(creds, tvRegion, tmdbCountry, scope);
  const cached = responseCache.get(rKey);

  if (cached && shouldServeTrendingResponseCache(cached)) {
    if (rawHints.length > 0) {
      setServerEpgTitlesBatch(creds, rawHints);
    }
    return {
      items: cached.items,
      tmdbCountry: cached.tmdbCountry,
      cached: true,
    };
  }

  const entry = await getCachedLiveCatalogEntry(creds);
  const { bundle, index } = entry;
  const streamById = catalogStreamLookup(entry);
  const categoryRows = bundle.categories.map((c) => ({
    category_id: c.category_id,
    category_name: c.category_name,
  }));
  const hints = filterEpgHintsForRegion(
    rawHints,
    tvRegion,
    streamById,
    categoryRows,
    scope
  );

  await hydrateServerEpgCache(creds);
  if (hints.length > 0) {
    setServerEpgTitlesBatch(creds, hints);
  }

  let channels = collectRegionalStreams(
    creds,
    tvRegion,
    bundle,
    index,
    entry,
    scope
  );

  if (channels.length === 0 && tvRegion !== "All") {
    channels = collectRegionalStreams(creds, "All", bundle, index, entry, scope);
  }

  channels = mergeChannelsWithHints(
    channels,
    hints,
    streamById,
    tvRegion,
    categoryRows,
    scope
  );

  const channelById = new Map<number, LiveStream>();
  for (const c of channels) channelById.set(c.stream_id, c);
  for (const { streamId } of hints) {
    const s = streamById.get(streamId);
    if (!s || !streamAllowed(s, categoryRows, scope, tvRegion)) continue;
    channelById.set(streamId, s);
  }

  const recentIds = new Set<number>();
  const favIds = new Set<number>();
  for (const id of opts?.priorityStreamIds ?? []) {
    recentIds.add(id);
  }

  const snapshots = new Map<number, StreamEpgSnapshot>();
  mergeEpgHintsIntoSnapshots(snapshots, hints);
  dropEndedSnapshots(snapshots);

  const candidateIds = pickLiveDiscoveryCandidateIds(
    [...channelById.values()],
    [],
    [],
    LIVE_TRENDING_ON_TV_MAX_SCAN,
    [
      ...(opts?.priorityStreamIds ?? []),
      ...hints.slice(0, MAX_HINT_STREAMS).map((h) => h.streamId),
    ]
  );

  const hintFetchIds = hints
    .map((h) => h.streamId)
    .filter((id) => !snapshots.has(id));

  await fillEpgSnapshots(
    creds,
    hintFetchIds,
    snapshots,
    channelById,
    categoryRows
  );
  await fillEpgSnapshots(
    creds,
    candidateIds,
    snapshots,
    channelById,
    categoryRows
  );

  let { movieTrending, tvTrending } = await readTmdbTrendingFromDb(tmdbCountry);
  if (
    movieTrending.length === 0 &&
    tvTrending.length === 0 &&
    process.env.TMDB_API_TOKEN?.trim()
  ) {
    await syncTmdbTrendingToDb(tmdbCountry);
    ({ movieTrending, tvTrending } = await readTmdbTrendingFromDb(tmdbCountry));
  }
  const tmdbMerged = mergeTmdbTrendingLists(movieTrending, tvTrending);

  const items = assembleTrendingOnTvShelf(
    candidateIds,
    channelById,
    snapshots,
    tmdbMerged,
    recentIds,
    favIds
  );

  if (items.length > 0) {
    responseCache.set(rKey, { items, tmdbCountry, at: Date.now() });
  }
  if (responseCache.size > 200) {
    const oldest = [...responseCache.entries()].sort(
      (a, b) => a[1].at - b[1].at
    )[0];
    if (oldest) responseCache.delete(oldest[0]);
  }

  return { items, tmdbCountry, cached: false };
}