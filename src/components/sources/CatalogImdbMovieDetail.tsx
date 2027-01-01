"use client";

import { PlayFromSourceMenu } from "@/components/sources/PlayFromSourceMenu";
import { GenreChips } from "@/components/GenreChips";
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
      pick.type === "playlist" ? "Playlist"
      : pick.type === "source"
        ? access.grantedSources.find((s) => s.id === pick.sourceId)?.name ?? "Source"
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
        <Link href="/app/movies" className="text-(--brand-2) hover:underline mt-4 inline-block">
          Back to movies
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/app/movies"
        className="inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text)"
      >
        <ArrowLeft className="size-4" /> Movies
      </Link>
      <div className="grid grid-cols-12 gap-6">
        <div className="col-span-12 md:col-span-4">
          {poster ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={poster}
              alt=""
              className="w-full rounded-2xl border border-(--line) aspect-[2/3] object-cover"
            />
          ) : (
            <div className="aspect-[2/3] rounded-2xl bg-(--bg-3) border border-(--line)" />
          )}
        </div>
        <div className="col-span-12 md:col-span-8">
          <h1 className="text-2xl font-semibold">{meta.name}</h1>
          {meta.year ? (
            <p className="text-(--text-dim) mt-1">{meta.year}</p>
          ) : null}
          {meta.genres?.length ? (
            <div className="mt-4">
              <GenreChips genre={meta.genres.join(", ")} />
            </div>
          ) : null}
          {meta.synopsis ? (
            <p className="mt-5 leading-relaxed text-(--text) max-w-3xl">
              {meta.synopsis}
            </p>
          ) : null}
          <div className="mt-7">
            <PlayFromSourceMenu
              disabled={!access.ready}
              sources={access.grantedSources}
              currentLabel={playingLabel}
              onPlay={(pick) => void runPlay(pick)}
            />
          </div>
          {playingLabel ? (
            <p className="text-xs text-(--text-muted) mt-2">
              Now playing: {playingLabel}
            </p>
          ) : null}
          {playError ? (
            <p className="text-sm text-(--danger) mt-2" role="alert">
              {playError}
            </p>
          ) : null}
        </div>
      </div>
    </div>
  );
}