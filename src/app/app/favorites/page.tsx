"use client";

import { LiveChannelTile } from "@/components/LiveChannelTile";
import { TvSpatialGrid } from "@/components/TvSpatialGrid";
import { MediaCard } from "@/components/MediaCard";
import { SectionHeader } from "@/components/SectionHeader";
import {
  VirtualLiveChannelGrid,
  VirtualMediaCatalogGrid,
} from "@/components/VirtualMediaCatalogGrid";
import {
  buildLiveFlipPlaylist,
  liveStreamToPlayerSource,
  stubLiveStreamFromFavorite,
} from "@/lib/live-flip-playlist";
import { IptvProviderEmptyState } from "@/components/IptvProviderEmptyState";
import { useCatalogOnlyBrowse } from "@/hooks/use-catalog-only-browse";
import { useAuth } from "@/store/auth";
import { usePlayer } from "@/store/player";
import { usePrefs } from "@/store/preferences";
import { Heart } from "lucide-react";

const VIRTUAL_MIN = 18;

export default function FavoritesPage() {
  const { active: catalogOnly } = useCatalogOnlyBrowse();
  const creds = useAuth((s) => s.creds);
  const { play } = usePlayer();
  const { favorites, isFavorite, toggleFavorite, addRecent } = usePrefs();

  const live = favorites.filter((f) => f.kind === "live");
  const movies = favorites.filter((f) => f.kind === "movie");
  const series = favorites.filter((f) => f.kind === "series");

  if (!creds && !catalogOnly) {
    return (
      <div className="text-(--text-muted) text-sm py-8" aria-busy>
        Loading…
      </div>
    );
  }

  return (
    <div className="space-y-10">
      <SectionHeader
        eyebrow="Saved"
        title="My List"
        description="Your saved channels, movies, and series — all in one place."
      />

      {favorites.length === 0 && (
        <div className="card p-12 text-center text-(--text-dim)">
          <Heart className="size-7 mx-auto text-(--text-muted) mb-3" />
          <div className="text-base text-(--text)">Your list is empty</div>
          <div className="text-sm mt-1 text-(--text-muted)">
            Tap the heart on any channel, movie, or series to add it to My List.
          </div>
        </div>
      )}

      {catalogOnly && live.length === 0 ? (
        <section className="space-y-4">
          <h2 className="text-sm uppercase tracking-wider text-(--text-muted)">
            Live channels
          </h2>
          <IptvProviderEmptyState
            title="Save live channels after you connect"
            description="My List can hold catalog movies and series now. Live channels need an IPTV provider linked to this account."
          />
        </section>
      ) : null}

      {live.length > 0 && creds ? (
        <section>
          <h2 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
            Live channels
          </h2>
          {live.length >= VIRTUAL_MIN ? (
            <VirtualLiveChannelGrid
              items={live}
              maxItems={300}
              itemKey={(c) => c.id}
              renderItem={(c) => (
                <LiveChannelTile
                  streamId={c.id}
                  name={c.name}
                  icon={c.icon}
                  isFavorite
                  onToggleFavorite={() =>
                    toggleFavorite({
                      kind: c.kind,
                      id: c.id,
                      name: c.name,
                      icon: c.icon,
                    })
                  }
                  onClick={() => {
                    const stream = stubLiveStreamFromFavorite(c);
                    const flipStreams = live.map(stubLiveStreamFromFavorite);
                    play(liveStreamToPlayerSource(creds, stream), {
                      playlist: buildLiveFlipPlaylist(creds, flipStreams),
                    });
                    addRecent(c);
                  }}
                />
              )}
            />
          ) : (
            <TvSpatialGrid className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {live.map((c) => (
                <LiveChannelTile
                  key={c.id}
                  streamId={c.id}
                  name={c.name}
                  icon={c.icon}
                  isFavorite
                  onToggleFavorite={() =>
                    toggleFavorite({
                      kind: c.kind,
                      id: c.id,
                      name: c.name,
                      icon: c.icon,
                    })
                  }
                  onClick={() => {
                    const stream = stubLiveStreamFromFavorite(c);
                    const flipStreams = live.map(stubLiveStreamFromFavorite);
                    play(liveStreamToPlayerSource(creds, stream), {
                      playlist: buildLiveFlipPlaylist(creds, flipStreams),
                    });
                    addRecent(c);
                  }}
                />
              ))}
            </TvSpatialGrid>
          )}
        </section>
      ) : null}

      {movies.length > 0 && (
        <section>
          <h2 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
            Movies
          </h2>
          {movies.length >= VIRTUAL_MIN ? (
            <VirtualMediaCatalogGrid
              items={movies}
              maxItems={300}
              itemKey={(m) => m.id}
              revision={movies.length}
              renderItem={(m) => (
                <MediaCard
                  href={`/app/movies/${m.id}`}
                  poster={m.icon}
                  title={m.name}
                  isFavorite={isFavorite("movie", m.id)}
                  onToggleFavorite={() =>
                    toggleFavorite({
                      kind: m.kind,
                      id: m.id,
                      name: m.name,
                      icon: m.icon,
                    })
                  }
                />
              )}
            />
          ) : (
            <TvSpatialGrid className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
              {movies.map((m) => (
                <MediaCard
                  key={m.id}
                  href={`/app/movies/${m.id}`}
                  poster={m.icon}
                  title={m.name}
                  isFavorite={isFavorite("movie", m.id)}
                  onToggleFavorite={() =>
                    toggleFavorite({
                      kind: m.kind,
                      id: m.id,
                      name: m.name,
                      icon: m.icon,
                    })
                  }
                />
              ))}
            </TvSpatialGrid>
          )}
        </section>
      )}

      {series.length > 0 && (
        <section>
          <h2 className="text-sm uppercase tracking-wider text-(--text-muted) mb-3">
            Series
          </h2>
          {series.length >= VIRTUAL_MIN ? (
            <VirtualMediaCatalogGrid
              items={series}
              maxItems={300}
              itemKey={(s) => s.id}
              revision={series.length}
              renderItem={(s) => (
                <MediaCard
                  href={`/app/series/${s.id}`}
                  poster={s.icon}
                  title={s.name}
                  isFavorite={isFavorite("series", s.id)}
                  onToggleFavorite={() =>
                    toggleFavorite({
                      kind: s.kind,
                      id: s.id,
                      name: s.name,
                      icon: s.icon,
                    })
                  }
                />
              )}
            />
          ) : (
            <TvSpatialGrid className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5 gap-4">
              {series.map((s) => (
                <MediaCard
                  key={s.id}
                  href={`/app/series/${s.id}`}
                  poster={s.icon}
                  title={s.name}
                  isFavorite={isFavorite("series", s.id)}
                  onToggleFavorite={() =>
                    toggleFavorite({
                      kind: s.kind,
                      id: s.id,
                      name: s.name,
                      icon: s.icon,
                    })
                  }
                />
              ))}
            </TvSpatialGrid>
          )}
        </section>
      )}
    </div>
  );
}
