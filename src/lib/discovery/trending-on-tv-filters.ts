import type { StreamEpgSnapshot } from "@/lib/discovery/live-epg";
import { isEpgTitleCacheFresh } from "@/lib/epg-cache-fresh";
import { filterByVisibleCategory } from "@/lib/live-visibility-scope";
import { filterAdultLiveStreams } from "@/lib/live-stream-filter";
import { liveVisibilityKey } from "@/lib/live-visibility-scope";
import { looksAdult } from "@/lib/utils";
import type { LiveStream } from "@/lib/xtream-types";

export type TrendingEpgTitleHint = {
  streamId: number;
  title: string;
  at?: number;
  endSec?: number;
};

export type TrendingScopeOpts = {
  allowedCategoryIds?: ReadonlySet<string>;
  hideAdult: boolean;
  parentalUnlocked: boolean;
};

function categoryNameById(
  categories: { category_id: string; category_name: string }[],
  stream: LiveStream
): string {
  const sid = String(stream.category_id);
  return categories.find((c) => String(c.category_id) === sid)?.category_name ?? "";
}

export function nonAdultCategoryIdSet(
  categories: { category_id: string; category_name: string }[],
  visible?: ReadonlySet<string>
): Set<string> {
  const out = new Set<string>();
  for (const c of categories) {
    const id = String(c.category_id);
    if (visible && !visible.has(id)) continue;
    if (looksAdult({ category_name: c.category_name })) continue;
    out.add(id);
  }
  return out;
}

export function streamAllowedInTrendingScope(
  stream: LiveStream,
  categories: { category_id: string; category_name: string }[],
  scope: TrendingScopeOpts
): boolean {
  const catId = String(stream.category_id);
  if (scope.allowedCategoryIds && !scope.allowedCategoryIds.has(catId)) {
    return false;
  }
  if (!scope.hideAdult || scope.parentalUnlocked) return true;
  const catName = categoryNameById(categories, stream);
  if (looksAdult({ category_name: catName })) return false;
  return !looksAdult({ name: stream.name, is_adult: stream.is_adult });
}

export function filterTrendingStreams(
  streams: LiveStream[],
  categories: { category_id: string; category_name: string }[],
  scope: TrendingScopeOpts
): LiveStream[] {
  const list = filterByVisibleCategory(streams, scope.allowedCategoryIds);
  if (!scope.hideAdult || scope.parentalUnlocked) return list;
  const allowedCatIds = nonAdultCategoryIdSet(categories, scope.allowedCategoryIds);
  return filterAdultLiveStreams(
    list,
    allowedCatIds,
    scope.hideAdult,
    scope.parentalUnlocked
  );
}

export function filterTrendingEpgHints(
  hints: TrendingEpgTitleHint[],
  streamById: Map<number, LiveStream>,
  categories: { category_id: string; category_name: string }[],
  scope: TrendingScopeOpts,
  nowMs = Date.now()
): TrendingEpgTitleHint[] {
  const nowSec = Math.floor(nowMs / 1000);
  return hints.filter((hint) => {
    if (
      hint.endSec != null &&
      Number.isFinite(hint.endSec) &&
      nowSec >= hint.endSec
    ) {
      return false;
    }
    if (
      hint.at != null &&
      !isEpgTitleCacheFresh(
        { title: hint.title, at: hint.at, endSec: hint.endSec },
        nowMs
      )
    ) {
      return false;
    }
    const stream = streamById.get(hint.streamId);
    if (!stream) return false;
    return streamAllowedInTrendingScope(stream, categories, scope);
  });
}

export function mergeEpgHintsIntoSnapshots(
  snapshots: Map<number, StreamEpgSnapshot>,
  hints: TrendingEpgTitleHint[],
  nowMs = Date.now()
): void {
  const nowSec = Math.floor(nowMs / 1000);
  for (const { streamId, title, endSec } of hints) {
    const trimmed = title?.trim();
    if (!trimmed || !Number.isFinite(streamId) || streamId <= 0) continue;
    if (endSec != null && Number.isFinite(endSec) && nowSec >= endSec) continue;
    snapshots.set(streamId, {
      nowTitle: trimmed,
      nowEndSec: endSec,
    });
  }
}

export function dropEndedSnapshots(
  snapshots: Map<number, StreamEpgSnapshot>,
  nowSec = Math.floor(Date.now() / 1000)
): void {
  for (const [streamId, snap] of snapshots) {
    const end = snap.nowEndSec;
    if (end != null && Number.isFinite(end) && nowSec >= end) {
      snapshots.delete(streamId);
    }
  }
}

export function trendingResponseCacheKeySuffix(scope: TrendingScopeOpts): string {
  const vis = scope.allowedCategoryIds
    ? liveVisibilityKey([...scope.allowedCategoryIds])
    : "";
  const safe =
    scope.hideAdult && !scope.parentalUnlocked ? "safe" : "open";
  return `${vis}|${safe}`;
}