"use client";

import { airedEpisodes } from "@/lib/vod-metadata/episode-aired";
import { PlayFromSourceMenu } from "@/components/sources/PlayFromSourceMenu";
import { playFromPickerSources } from "@/lib/stream-sources/play-from-visibility";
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
import { useMemo, useState } from "react";

export function CatalogImdbSeriesDetail({ imdbId }: { imdbId: string }) {
  const creds = useAuth((s) => s.creds);
  const { play } = usePlayer();
  const access = useSourcesAccessState();
  const useAdminResolveApi = useStreamlyAdmin().data === true;
  const [playError, setPlayError] = useState<string | null>(null);
  const [playingLabel, setPlayingLabel] = useState<string | null>(null);
  const [season, setSeason] = useState<string | null>(null);

  const catalogMeta = useVodCatalogMetadata({
    kind: "series",
    imdbId,
    enabled: true,
  });

  const meta = catalogMeta.data;
  const seasons = useMemo(() => {
    const eps = airedEpisodes(meta?.episodes);
    const set = new Set(eps.map((e) => e.season));
    const sorted = [...set].sort((a, b) => a - b);
    const regular = sorted.filter((n) => n > 0);
    return (regular.length ? regular : sorted).map(String);
  }, [meta?.episodes]);

  const activeSeason = season ?? seasons[0] ?? "1";
  const seasonEpisodes = useMemo(() => {
    const s = Number(activeSeason);
    return airedEpisodes(meta?.episodes).filter((e) => e.season === s);
  }, [meta?.episodes, activeSeason]);

  async function runPlay(episode: number, pick: PlayFromChoice) {
    setPlayError(null);
    if (!access.ready) return;
    if (!meta?.imdbId) return;
    const result = await resolveCatalogStreamPlayback(
      null,
      {
        kind: "series",
        imdbId: meta.imdbId,
        season: Number(activeSeason),
        episode,
      },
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
    setPlayingLabel(result.source.sourceLabel ?? null);
    play({
      kind: "series",
      id: 0,
      streamId: episode,
      title: meta.name ?? "Series",
      subtitle: `S${activeSeason} · E${episode}`,
      poster: meta.poster ?? undefined,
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
        <p>Could not load this series from the catalog.</p>
        <Link href="/app/series" className="text-(--brand-2) hover:underline mt-4 inline-block">
          Back to TV shows
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Link
        href="/app/series"
        className="inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text)"
      >
        <ArrowLeft className="size-4" /> TV Shows
      </Link>
      <h1 className="text-2xl font-semibold">{meta.name}</h1>
      {meta.year ? <p className="text-(--text-dim)">{meta.year}</p> : null}
      {meta.genres?.length ? (
        <GenreChips genre={meta.genres.join(", ")} />
      ) : null}
      {meta.synopsis ? (
        <p className="leading-relaxed max-w-3xl">{meta.synopsis}</p>
      ) : null}
      {seasons.length > 1 ? (
        <p className="text-xs text-(--text-muted)">
          Prefer season tabs on full detail — showing season {activeSeason}
        </p>
      ) : null}
      <ul className="space-y-2">
        {seasonEpisodes.map((ep) => (
          <li
            key={`${ep.season}-${ep.episode}`}
            className="card p-4 flex flex-wrap items-center justify-between gap-3"
          >
            <div>
              <p className="font-medium">
                S{ep.season} · E{ep.episode}
                {ep.title ? ` — ${ep.title}` : ""}
              </p>
            </div>
            <PlayFromSourceMenu
              disabled={!access.ready}
              sources={playFromPickerSources(access.sourcesMode, access.grantedSources)}
              currentLabel={playingLabel}
              playLabel="Play"
              onPlay={(pick) => void runPlay(ep.episode, pick)}
            />
          </li>
        ))}
      </ul>
      {playError ? (
        <p className="text-sm text-(--danger)" role="alert">
          {playError}
        </p>
      ) : null}
    </div>
  );
}