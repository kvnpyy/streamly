import type { EnrichedEpisode } from "@/lib/vod-metadata/types";
import { Play } from "lucide-react";

export function VodNextEpisodeCard({
  episode,
  onPlay,
}: {
  episode: EnrichedEpisode;
  onPlay?: () => void;
}) {
  return (
    <div className="card p-4 mt-6 flex flex-wrap items-center justify-between gap-3 border border-(--brand)/25 bg-(--brand)/5">
      <div>
        <p className="text-xs uppercase tracking-wide text-(--text-dim)">Next up</p>
        <p className="font-medium text-(--text)">
          S{episode.season}E{episode.episode}
          {episode.title ? ` · ${episode.title}` : ""}
        </p>
        {episode.released ? (
          <p className="text-xs text-(--text-muted) mt-1">Aired {episode.released}</p>
        ) : null}
      </div>
      {onPlay ? (
        <button
          type="button"
          onClick={onPlay}
          className="inline-flex items-center gap-2 h-10 px-4 rounded-xl btn-brand text-sm font-medium"
        >
          <Play className="size-4 fill-white" /> Play next
        </button>
      ) : null}
    </div>
  );
}