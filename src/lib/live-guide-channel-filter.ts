/**
 * Live TV "channels with guide" filter — uses server XMLTV coverage sets.
 */

import type { LiveShelfMeta } from "@/lib/live-category-shelf";
import type { LiveStream } from "@/lib/xtream-types";
import type { LiveGuideCoverageSet } from "@/lib/live-guide-coverage-client";

export function filterLiveStreamsByGuideSet(
  streams: LiveStream[],
  showAllChannels: boolean,
  withGuide: LiveGuideCoverageSet | null | undefined,
  guideReady: boolean
): LiveStream[] {
  if (showAllChannels) return streams;
  if (!guideReady || !withGuide) return [];
  return streams.filter((s) => withGuide.has(s.stream_id));
}

export function filterLiveShelvesByGuideSet(
  shelves: LiveShelfMeta[],
  showAllChannels: boolean,
  withGuide: LiveGuideCoverageSet | null | undefined,
  guideReady: boolean
): LiveShelfMeta[] {
  if (showAllChannels) return shelves;
  if (!guideReady || !withGuide) return [];
  const out: LiveShelfMeta[] = [];
  for (const shelf of shelves) {
    const preview = filterLiveStreamsByGuideSet(
      shelf.preview,
      false,
      withGuide,
      true
    );
    if (!preview.length) continue;
    out.push({
      ...shelf,
      preview,
    });
  }
  return out;
}

export function liveSearchGuideSubtitle(
  baseCategory: string | undefined,
  streamId: number,
  opts: {
    searching: boolean;
    showAllChannels: boolean;
    withGuide: LiveGuideCoverageSet | null | undefined;
    guideReady: boolean;
  }
): string | undefined {
  if (
    !opts.searching ||
    opts.showAllChannels ||
    !opts.guideReady ||
    !opts.withGuide
  ) {
    return baseCategory;
  }
  if (opts.withGuide.has(streamId)) return baseCategory;
  return [baseCategory, "No TV guide"].filter(Boolean).join(" · ");
}