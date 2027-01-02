"use client";

import { CatalogImdbDetailLayout } from "@/components/sources/CatalogImdbDetailLayout";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import { recordCatalogSourcesPlayback } from "@/lib/catalog-sources-playback-recent";
import { resolveCatalogStreamPlayback } from "@/lib/stream-source-playback-client";
import { useVodCatalogMetadata } from "@/hooks/use-vod-catalog-metadata";
import { useAuth } from "@/store/auth";
import { usePrefs } from "@/store/preferences";
import { usePlayer } from "@/store/player";
import { ArrowLeft, Play } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function CatalogImdbMovieDetail({ imdbId }: { imdbId: string }) {
  const creds = useAuth((s) => s.creds);
  const { play } = usePlayer();
  const access = useSourcesAccessState();
  const useAdminResolveApi = useStreamlyAdmin().data === true;
  const { isFavorite, toggleFavorite } = usePrefs();
  const [playError, setPlayError] = useState<string | null>(null);
  const [playingLabel, setPlayingLabel] = useState<string | null>(null);

  const catalogMeta = useVodCatalogMetadata({
    kind: "movie",
    imdbId,
    enabled: true,
  });

  const meta = catalogMeta.data;
  const favoriteId = Number(meta?.tmdbId) || 0;
  const fav = favoriteId > 0 && isFavorite("movie", favoriteId);

  async function runPlay() {
    setPlayError(null);
    if (!access.ready) return;
    if (!meta?.imdbId) return;
    const result = await resolveCatalogStreamPlayback(
      null,
      { kind: "movie", imdbId: meta.imdbId, tmdbId: meta.tmdbId },
      {
        accessReady: access.ready,
        canUseSources: access.canUseSources,
        iptvFallbackEnabled: access.iptvFallbackEnabled,
        sourcesMode: access.sourcesMode,
        useAdminResolveApi,
        creds,
        pick: { type: "auto" },
      }
    );
    if (!result.ok) {
      setPlayError(result.message);
      return;
    }
    setPlayingLabel(result.source.sourceLabel ?? null);
    const source = {
      kind: "movie" as const,
      id: favoriteId || Number(meta.tmdbId) || 0,
      title: meta.name ?? "Movie",
      subtitle: meta.year ?? undefined,
      poster: meta.poster ?? undefined,
      url: result.source.url,
      tmdbId: meta.tmdbId ?? undefined,
      catalogImdbId: meta.imdbId,
      catalogTmdbId: meta.tmdbId ?? undefined,
      sourceLabel: result.source.sourceLabel,
      embedPlayback: result.source.embedPlayback,
      embedProxyUrl: result.source.embedProxyUrl,
      embedSandbox: result.source.embedSandbox,
      catalogProviderServers: result.source.catalogProviderServers,
      catalogProviderIndex: result.source.catalogProviderIndex,
      playbackFallbacks: result.source.playbackFallbacks,
    };
    play(source);
    recordCatalogSourcesPlayback(source);
  }

  if (catalogMeta.isLoading) {
    return <p className="text-sm text-(--text-dim)">Loading…</p>;
  }
  if (!meta?.matched) {
    return (
      <div className="card p-8 text-center text-(--text-dim)">
        <p>Could not load this title from the catalog.</p>
        <Link
          href="/app/movies"
          className="text-(--brand-2) hover:underline mt-4 inline-block"
        >
          Back to movies
        </Link>
      </div>
    );
  }

  return (
    <CatalogImdbDetailLayout
      meta={meta}
      mediaType="movie"
      listBackHref="/app/movies"
      backLink={
        <Link
          href="/app/movies"
          className="inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text)"
        >
          <ArrowLeft className="size-4" /> Movies
        </Link>
      }
      myList={{ active: fav }}
      onToggleMyList={() => {
        if (!meta.name || favoriteId <= 0) return;
        toggleFavorite({
          kind: "movie",
          id: favoriteId,
          name: meta.name,
          icon: meta.poster ?? undefined,
          meta: { imdbId: meta.imdbId ?? imdbId },
        });
      }}
      playAction={
        <button
          type="button"
          data-tv-card-root
          disabled={!access.ready}
          onClick={() => void runPlay()}
          className="inline-flex items-center justify-center gap-2 min-h-11 min-w-11 px-5 rounded-xl btn-brand font-medium text-sm"
        >
          <Play className="size-4 fill-white" aria-hidden />
          Play
        </button>
      }
      playError={playError}
      playingLabel={playingLabel}
    />
  );
}