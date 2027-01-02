"use client";

import { ChannelTile } from "@/components/ChannelTile";
import { MediaShelf } from "@/components/MediaShelf";
import { useLiveDiscoveryEpg } from "@/hooks/use-live-discovery-epg";
import { buildHomeLiveChannelList } from "@/lib/home-live-channels";
import {
  buildLiveFlipPlaylist,
  liveStreamToPlayerSource,
} from "@/lib/live-flip-playlist";
import { looksAdult } from "@/lib/utils";
import type { CatalogSourcesShelvesPayload } from "@/lib/sources-home-initial";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import type { VodCatalogKind } from "@/lib/vod-metadata/types";
import type { XtreamCredentials } from "@/lib/xtream-types";
import type { Favorite, RecentItem } from "@/lib/prefs-item-types";
import type { PlayerPlaylist, PlayerSource } from "@/store/player";
import { usePlayer } from "@/store/player";
import { usePrefs } from "@/store/preferences";
import Link from "next/link";
import { useMemo } from "react";

function toShelfItems(
  kind: VodCatalogKind,
  items: CatalogSourcesBrowseItem[],
  badgeAt?: number
) {
  const base = kind === "movie" ? "/app/movies" : "/app/series";
  return items.map((item, i) => ({
    id: item.imdbId as unknown as number,
    href: `${base}/${item.imdbId}`,
    poster: item.poster,
    title: item.title,
    subtitle: item.year,
    rating: item.rating,
    badge: badgeAt != null && i < badgeAt ? String(i + 1) : undefined,
  }));
}

export function SourcesHomeDashboardTail({
  creds,
  movieShelves,
  seriesShelves,
  effectiveRecents,
  effectiveFavorites,
  safe,
}: {
  creds: XtreamCredentials;
  movieShelves: CatalogSourcesShelvesPayload;
  seriesShelves: CatalogSourcesShelvesPayload;
  effectiveRecents: RecentItem[];
  effectiveFavorites: Favorite[];
  safe: boolean;
}) {
  const { play } = usePlayer();
  const recents = usePrefs((s) => s.recents);
  const favorites = usePrefs((s) => s.favorites);
  const isFavorite = usePrefs((s) => s.isFavorite);
  const toggleFavorite = usePrefs((s) => s.toggleFavorite);
  const addRecent = usePrefs((s) => s.addRecent);

  const liveChannels = useMemo(() => {
    const list = buildHomeLiveChannelList(effectiveRecents, effectiveFavorites);
    if (!safe) return list.slice(0, 18);
    return list
      .filter((c) => !looksAdult({ name: c.name, is_adult: c.is_adult }))
      .slice(0, 18);
  }, [effectiveRecents, effectiveFavorites, safe]);

  const liveDiscovery = useLiveDiscoveryEpg({
    channels: liveChannels,
    creds,
    recents,
    favorites,
    enabled: liveChannels.length > 0,
    livingRoom: true,
  });

  const nowPlayingByStream = useMemo(() => {
    const map = new Map<number, string>();
    for (const row of liveDiscovery.onNow) {
      map.set(row.stream.stream_id, row.programmeTitle || row.stream.name);
    }
    return map;
  }, [liveDiscovery.onNow]);

  const genreRows = useMemo(() => {
    const out: Array<{
      kind: VodCatalogKind;
      genre: string;
      items: CatalogSourcesBrowseItem[];
    }> = [];
    for (const row of (movieShelves.genreShelves ?? []).slice(0, 2)) {
      out.push({ kind: "movie", genre: row.genre, items: row.items });
    }
    for (const row of (seriesShelves.genreShelves ?? []).slice(0, 1)) {
      out.push({ kind: "series", genre: row.genre, items: row.items });
    }
    return out;
  }, [movieShelves.genreShelves, seriesShelves.genreShelves]);

  return (
    <>
      <section data-home-section="trending-shows" data-tv-shelf-row>
        <MediaShelf
          title="Trending Shows"
          seeAllHref="/app/series"
          items={toShelfItems("series", seriesShelves.trending ?? [])}
        />
      </section>

      <section data-home-section="top-10" data-tv-shelf-row>
        <MediaShelf
          eyebrow="Today"
          title="Top 10 on Streamly"
          items={toShelfItems(
            "movie",
            (movieShelves.trending ?? []).slice(0, 10),
            10
          )}
        />
      </section>

      {liveChannels.length > 0 ? (
        <section data-home-section="live-tv" data-tv-shelf-row>
          <LiveTvHomeRow
            creds={creds}
            channels={liveChannels}
            onNow={nowPlayingByStream}
            play={play}
            addRecent={addRecent}
            isFavorite={isFavorite}
            toggleFavorite={toggleFavorite}
          />
        </section>
      ) : null}

      {genreRows.map((row) => (
        <section
          key={`${row.kind}-${row.genre}`}
          data-home-section="genre"
          data-tv-shelf-row
          className="[content-visibility:auto] [contain-intrinsic-size:auto_340px]"
        >
          <MediaShelf
            title={
              row.kind === "movie"
                ? `${row.genre} Movies`
                : `${row.genre} Shows`
            }
            items={toShelfItems(row.kind, row.items)}
          />
        </section>
      ))}
    </>
  );
}

function LiveTvHomeRow({
  creds,
  channels,
  onNow,
  play,
  addRecent,
  isFavorite,
  toggleFavorite,
}: {
  creds: XtreamCredentials;
  channels: ReturnType<typeof buildHomeLiveChannelList>;
  onNow: Map<number, string>;
  play: (source: PlayerSource, opts?: { playlist?: PlayerPlaylist }) => void;
  addRecent: (item: Omit<Favorite, "addedAt">) => void;
  isFavorite: (kind: "live", id: number) => boolean;
  toggleFavorite: (item: Omit<Favorite, "addedAt">) => void;
}) {
  return (
    <div className="space-y-3">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-lg font-semibold">Live TV</h2>
        <Link
          href="/app/live"
          className="text-sm text-(--text-dim) hover:text-(--text)"
        >
          Open guide →
        </Link>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-hide snap-x">
        {channels.map((c) => (
          <div
            key={c.stream_id}
            className="shrink-0 w-[10.5rem] snap-start"
            data-tv-card-root
            tabIndex={0}
          >
            <ChannelTile
              number={c.num}
              name={c.name}
              icon={c.stream_icon}
              nowPlaying={onNow.get(c.stream_id)}
              isFavorite={isFavorite("live", c.stream_id)}
              onToggleFavorite={() =>
                toggleFavorite({
                  kind: "live",
                  id: c.stream_id,
                  name: c.name,
                  icon: c.stream_icon,
                })
              }
              onClick={() => {
                play(liveStreamToPlayerSource(creds, c), {
                  playlist: buildLiveFlipPlaylist(creds, channels),
                });
                addRecent({
                  kind: "live",
                  id: c.stream_id,
                  name: c.name,
                  icon: c.stream_icon,
                });
              }}
            />
          </div>
        ))}
      </div>
    </div>
  );
}