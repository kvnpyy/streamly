"use client";

import {
  initialProviderPlaybackState,
  providerPlaybackReducer,
  providerServerLabel,
  type ProviderPlaybackEvent,
  type ProviderPlaybackPhase,
  type ProviderPlaybackState,
} from "@/lib/provider-playback-reducer";
import { cn } from "@/lib/utils";
import { usePlayer } from "@/store/player";
import { useReducer } from "react";

type PlayerProviderControlsProps = {
  enabled: boolean;
  serverTotal: number;
  registerDispatch: (dispatch: (event: ProviderPlaybackEvent) => void) => void;
};

export function PlayerProviderControls({
  enabled,
  serverTotal,
  registerDispatch,
}: PlayerProviderControlsProps) {
  const [state, dispatch] = useReducer(
    providerPlaybackReducer,
    serverTotal,
    (total) => ({
      ...initialProviderPlaybackState(),
      phase: (total > 0 ? "loading" : "idle") as ProviderPlaybackPhase,
      serverTotal: total,
    })
  );
  registerDispatch(dispatch);

  const current = usePlayer((s) => s.current);
  const switchServer = usePlayer((s) => s.switchCatalogProviderServer);

  if (!enabled || !current?.catalogProviderServers?.length) {
    return null;
  }

  const total = current.catalogProviderServers.length;
  const index = (current.catalogProviderIndex ?? 0) + 1;
  const label = providerServerLabel(index, total);
  const optimizing =
    state.phase === "optimizing" || state.phase === "loading";

  return (
    <div
      className={cn(
        "pointer-events-auto flex flex-col items-center gap-2 px-4 pb-4 transition-opacity duration-300",
        optimizing ? "opacity-100" : "opacity-90"
      )}
    >
      {state.phase === "optimizing" ? (
        <p
          className="text-xs text-white/70 animate-pulse"
          role="status"
          aria-live="polite"
        >
          Optimizing connection… trying alternate server
        </p>
      ) : state.phase === "loading" ? (
        <div
          className="h-1 w-40 max-w-[60vw] overflow-hidden rounded-full bg-white/10"
          aria-hidden
        >
          <div className="h-full w-1/3 animate-[shimmer_1.2s_ease-in-out_infinite] rounded-full bg-white/40" />
        </div>
      ) : null}
      {label ? (
        <p className="text-[11px] uppercase tracking-wide text-white/45">
          {label}
        </p>
      ) : null}
      <button
        type="button"
        disabled={total < 2}
        onClick={() => {
          const switched = switchServer();
          if (switched) {
            dispatch({
              type: "manual_switch",
              serverIndex: ((current.catalogProviderIndex ?? 0) + 1) % total + 1,
            });
          }
        }}
        className={cn(
          "rounded-full border border-white/20 bg-black/55 px-4 py-2 text-sm text-white/90",
          "backdrop-blur-sm transition hover:border-white/35 hover:bg-black/70",
          "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-(--brand)"
        )}
      >
        Experiencing buffering? Switch Server
      </button>
    </div>
  );
}

export function providerControlsStateLabel(state: ProviderPlaybackState): string {
  return state.phase;
}