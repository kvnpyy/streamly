"use client";

import { PlayFromSourceMenu } from "@/components/sources/PlayFromSourceMenu";
import { CatalogDetailHero } from "@/components/catalog/CatalogDetailHero";
import { useSourcesAccessState } from "@/hooks/use-stream-sources-access";
import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import {
  resolveCatalogStreamPlayback,
  type PlayFromChoice,
} from "@/lib/stream-source-playback-client";
import { useVodCatalogMetadata } from "@/hooks/use-vod-catalog-metadata";
import { useAuth } from "@/store/auth";
import { usePlayer } from "@/store/player";
import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

export function CatalogImdbMovieDetail({ imdbId }: { imdbId: string }) {
  const creds = useAuth((s) => s.creds);
  const { play } = usePlayer();
  const access = useSourcesAccessState();
  const useAdminResolveApi = useStreamlyAdmin().data === true;
  const [playError, setPlayError] = useState<string | null>(null);
  const [playingLabel, setPlayingLabel] = useState<string | null>(null);

  const catalogMeta = useVodCatalogMetadata({
    kind: "movie",
    imdbId,
    enabled: true,
  });

  const meta = catalogMeta.data;
  const poster = meta?.poster;

  async function runPlay(pick: PlayFromChoice) {
    setPlayError(null);
    if (!access.ready) return;
    if (!meta?.imdbId) return;
    const label =
      pick.type === "playlist"
        ? "Playlist"
        : pick.type === "source"
          ? access.grantedSources.find((s) => s.id === pick.sourceId)?.name ??
            "Source"
          : "Auto";
    const result = await resolveCatalogStreamPlayback(
      null,
      { kind: "movie", imdbId: meta.imdbId },
      {
        accessReady: access.ready,
        canUseSources: access.canUseSources,
        iptvFallbackEnabled: access.iptvFallbackEnabled,
                      sourcesMode: access.sourcesMode,
        useAdminResolveApi,
        creds,
        pick,
      }
    );
    if (!result.ok) {
      setPlayError(result.message);
      return;
    }
    setPlayingLabel(result.source.sourceLabel ?? label);
    play({
      kind: "movie",
      id: 0,
      title: meta.name ?? "Movie",
      subtitle: meta.year ?? undefined,
      poster: poster ?? undefined,
      url: result.source.url,
      sourceLabel: result.source.sourceLabel,
      embedPlayback: result.source.embedPlayback,
      playbackFallbacks: result.source.playbackFallbacks,
    });
  }

  if (catalogMeta.isLoading) {
    return <p className="text-sm text-(--text-dim)">Loading…</p>;
  }
  if (!meta) {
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
    <CatalogDetailHero
      title={meta.name ?? "Movie"}
      backdrop={meta.background}
      poster={meta.poster}
      year={meta.year}
      rating={meta.rating}
      genres={meta.genres}
      synopsis={meta.synopsis}
      backLink={
        <Link
          href="/app/movies"
          className="inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text)"
        >
          <ArrowLeft className="size-4" /> Movies
        </Link>
      }
      actions={
        <>
          <PlayFromSourceMenu
            disabled={!access.ready}
            sources={access.grantedSources}
            currentLabel={playingLabel}
            onPlay={(pick) => void runPlay(pick)}
          />
          {playingLabel ? (
            <p className="basis-full text-xs text-(--text-muted)">
              Now playing: {playingLabel}
            </p>
          ) : null}
          {playError ? (
            <p className="basis-full text-sm text-(--danger)" role="alert">
              {playError}
            </p>
          ) : null}
        </>
      }
    />
  );
}