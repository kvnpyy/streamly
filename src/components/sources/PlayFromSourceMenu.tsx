"use client";

import type { PlayFromChoice } from "@/lib/stream-source-playback-client";
import { cn } from "@/lib/utils";
import { ChevronDown, Play } from "lucide-react";
import { useState } from "react";

type SourceOpt = { id: string; name: string };

export function PlayFromSourceMenu({
  sources,
  currentLabel,
  disabled,
  onPlay,
  playLabel = "Play",
}: {
  sources: SourceOpt[];
  currentLabel?: string | null;
  disabled?: boolean;
  onPlay: (pick: PlayFromChoice) => void;
  playLabel?: string;
}) {
  const [open, setOpen] = useState(false);
  const hasPicker = sources.length > 0;

  if (!hasPicker) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPlay({ type: "auto" })}
        className="inline-flex items-center gap-2 h-11 px-5 rounded-xl btn-brand font-medium disabled:opacity-60"
      >
        <Play className="size-4 fill-white" /> {playLabel}
      </button>
    );
  }

  return (
    <div className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        disabled={disabled}
        onClick={() => onPlay({ type: "auto" })}
        className="inline-flex items-center gap-2 h-11 px-5 rounded-xl btn-brand font-medium disabled:opacity-60"
      >
        <Play className="size-4 fill-white" /> {playLabel}
      </button>
      <div className="relative">
        <button
          type="button"
          disabled={disabled}
          onClick={() => setOpen((v) => !v)}
          className={cn(
            "inline-flex items-center gap-2 h-11 px-4 rounded-xl border border-(--line) text-sm font-medium",
            open && "bg-(--bg-3)"
          )}
          aria-expanded={open}
        >
          Play from
          <ChevronDown className="size-4" />
        </button>
        {open ? (
          <ul
            className="absolute z-20 mt-1 min-w-[12rem] rounded-xl border border-(--line) bg-(--bg-2) py-1 shadow-lg"
            role="menu"
          >
            {sources.map((s) => (
              <li key={s.id} role="none">
                <button
                  type="button"
                  role="menuitem"
                  className="w-full text-left px-3 py-2 text-sm hover:bg-(--bg-3)"
                  onClick={() => {
                    setOpen(false);
                    onPlay({ type: "source", sourceId: s.id });
                  }}
                >
                  {s.name}
                  {currentLabel === s.name ? (
                    <span className="text-(--text-muted)"> · playing</span>
                  ) : null}
                </button>
              </li>
            ))}
            <li role="none">
              <button
                type="button"
                role="menuitem"
                className="w-full text-left px-3 py-2 text-sm hover:bg-(--bg-3)"
                onClick={() => {
                  setOpen(false);
                  onPlay({ type: "playlist" });
                }}
              >
                IPTV playlist
                {currentLabel === "Playlist" ? (
                  <span className="text-(--text-muted)"> · playing</span>
                ) : null}
              </button>
            </li>
          </ul>
        ) : null}
      </div>
    </div>
  );
}