"use client";

import { OnAirSearchResults } from "@/components/OnAirSearchResults";
import { LiveChannelGridTile } from "@/components/live/LiveChannelGridTile";
import { VirtualLiveChannelGrid } from "@/components/VirtualMediaCatalogGrid";
import { useGlobalProgrammeSearch } from "@/hooks/use-global-programme-search";
import { useOnAirSearch } from "@/hooks/use-on-air-search";
import { liveChannelSearchQueryOptions } from "@/lib/live-catalog-search";
import { buildLiveChannelIndex } from "@/lib/live-channel-index";
import { isLiveProgrammeSearchEnabled } from "@/lib/live-epg-policy";
import { LIVE_LIST_MAX_CHANNELS } from "@/lib/live-guide-limits";
import type { TvRegion } from "@/lib/geo-continent";
import { MIN_SEARCH_QUERY_LEN } from "@/lib/search-normalize";
import type { LiveStream, XtreamCredentials } from "@/lib/xtream-types";
import { liveSearchGuideSubtitle } from "@/lib/live-guide-channel-filter";
import { useLiveGuideCoverageSet } from "@/lib/live-guide-coverage-client";
import { browseAccountKey, usePrefs } from "@/store/preferences";
import { useQuery } from "@tanstack/react-query";
import { SkeletonGrid } from "@/components/SectionHeader";
import { useMemo } from "react";

/** Full-catalog channel search on the lightweight shelf route (name + optional EPG). */
export function LiveShelfNameSearch({
  creds,
  qLower,
  categoryNameById,
  tvRegion,
  openChannel,
  isFavorite,
  onToggleFavorite,
}: {
  creds: XtreamCredentials;
  qLower: string;
  categoryNameById: Record<string, string>;
  tvRegion: TvRegion;
  openChannel: (c: LiveStream) => void;
  isFavorite: (id: number) => boolean;
  onToggleFavorite: (c: LiveStream) => void;
}) {
  const hideAdult = usePrefs((s) => s.hideAdult);
  const parentalUnlocked = usePrefs((s) => s.parentalUnlocked);
  const accountKey = browseAccountKey(creds);
  const liveShowAllChannels = usePrefs(
    (s) => s.browseByAccount[accountKey]?.liveShowAllChannels ?? false
  );
  const programmeSearchOn = isLiveProgrammeSearchEnabled();
  const searchEnabled = qLower.trim().length >= MIN_SEARCH_QUERY_LEN;

  const searchQuery = useQuery(
    liveChannelSearchQueryOptions(
      creds,
      qLower,
      "all",
      tvRegion,
      searchEnabled,
      hideAdult && !parentalUnlocked
    )
  );

  const nameMatched = searchQuery.data?.matches ?? [];
  const scanPool = searchQuery.data?.scanPool ?? nameMatched;

  const channelIndex = useMemo(() => {
    if (!qLower || !scanPool.length) return null;
    return buildLiveChannelIndex(scanPool);
  }, [qLower, scanPool]);

  const { liveMatches, programmeScanning } = useGlobalProgrammeSearch(
    creds,
    qLower,
    nameMatched,
    channelIndex,
    programmeSearchOn && searchEnabled && Boolean(channelIndex)
  );

  const onAir = useOnAirSearch(
    creds,
    qLower,
    "all",
    tvRegion,
    hideAdult && !parentalUnlocked
  );
  const onAirIds = useMemo(() => {
    const ids = new Set<number>();
    for (const match of onAir.data?.matches ?? []) ids.add(match.stream.stream_id);
    return ids;
  }, [onAir.data?.matches]);

  const matches = (programmeSearchOn ? liveMatches : nameMatched).filter(
    (stream) => !onAirIds.has(stream.stream_id)
  );
  const guideHasHits = (onAir.data?.matches.length ?? 0) > 0;

  const guideCoverageQuery = useLiveGuideCoverageSet(
    creds,
    matches,
    searchEnabled && matches.length > 0
  );
  const guideSet = guideCoverageQuery.data;
  const guideReady = guideCoverageQuery.isSuccess || matches.length === 0;

  if (!searchEnabled) {
    return (
      <div className="card p-8 text-center text-sm text-(--text-muted)">
        Type at least {MIN_SEARCH_QUERY_LEN} characters to search channels.
      </div>
    );
  }

  if ((searchQuery.isLoading || searchQuery.isFetching) && !searchQuery.data) {
    return (
      <>
        <OnAirSearchResults
          creds={creds}
          query={qLower}
          tvRegion={tvRegion}
          onPlay={(stream) => openChannel(stream)}
        />
        <SkeletonGrid variant="tile" count={8} />
      </>
    );
  }

  if (searchQuery.isError) {
    return (
      <div className="card p-8 text-center text-sm text-(--text-muted) space-y-3">
        <p>Search failed. Check your connection and try again.</p>
        <button
          type="button"
          onClick={() => void searchQuery.refetch()}
          className="h-9 px-4 rounded-xl btn-brand text-sm font-medium"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!matches.length && !programmeScanning && !guideHasHits && !onAir.isLoading) {
    return (
      <div className="card p-8 text-center text-sm text-(--text-muted)">
        Nothing on now or in the channel list matches that. Try the show title,
        the event name, or a shorter channel name.
        {searchQuery.data?.totalInScope != null &&
        searchQuery.data.totalInScope > (scanPool.length || 0) ? (
          <span className="block mt-2 text-xs">
            Showing partial results — refine your query for better matches.
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <>
      <OnAirSearchResults
        creds={creds}
        query={qLower}
        tvRegion={tvRegion}
        onPlay={(stream) => openChannel(stream)}
      />
      {programmeScanning ? (
        <p className="text-xs text-(--text-muted) mb-3">
          {matches.length === 0
            ? "Searching on-air programmes…"
            : "Scanning more programmes… (partial results)"}
        </p>
      ) : null}
      {matches.length > 0 ? (
        <VirtualLiveChannelGrid
          items={matches}
          maxItems={LIVE_LIST_MAX_CHANNELS}
          itemKey={(c) => c.stream_id}
          renderItem={(c) => (
            <LiveChannelGridTile
              stream={c}
              categoryLine={liveSearchGuideSubtitle(
                categoryNameById[c.category_id],
                c.stream_id,
                {
                  searching: true,
                  showAllChannels: liveShowAllChannels,
                  withGuide: guideSet,
                  guideReady,
                }
              )}
              isFavorite={isFavorite(c.stream_id)}
              onToggleFavorite={() => onToggleFavorite(c)}
              onPlay={() => openChannel(c)}
            />
          )}
        />
      ) : null}
    </>
  );
}
