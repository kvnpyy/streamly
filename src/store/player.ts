"use client";

import { trackStreamStarted } from "@/lib/analytics";
import { liveChannelFlipDebounceMs } from "@/lib/tv-playback-tune";
import { create } from "zustand";

export type PlayerPlaybackFallback = {
  url: string;
  sourceLabel: string;
  containerExt?: string;
  embedPlayback?: boolean;
  embedProxyUrl?: string;
  embedSandbox?: boolean;
};

export type PlayerSource = {
  kind: "live" | "movie" | "series";
  id: number;
  /** Xtream stream id for …/movie|series/…/ID.ext when it differs from `id` (series uses `id` as series_id). */
  streamId?: number;
  title: string;
  subtitle?: string;
  url: string;
  poster?: string;
  containerExt?: string;
  /** Catalog / Xtream runtime — seeds the seek bar before ffprobe. */
  durationSec?: number;
  /** TMDB movie id when the panel or collection lookup already knows it. */
  tmdbId?: string;
  /** Sources catalog ids for continue-watching + embed resume. */
  catalogImdbId?: string;
  catalogTmdbId?: string;
  catalogSeason?: number;
  catalogEpisode?: number;
  /** Admin multi-source resolver — label for the active stream URL. */
  sourceLabel?: string;
  /** Remaining URLs to try when playback fails (admin resolver + playlist fallback). */
  playbackFallbacks?: PlayerPlaybackFallback[];
  /** Full ordered catalog-provider list (Sources resolver) for manual server switch. */
  catalogProviderServers?: PlayerPlaybackFallback[];
  /** Zero-based index into `catalogProviderServers`. */
  catalogProviderIndex?: number;
  /** Load `url` in a sandboxed iframe instead of the video element. */
  embedPlayback?: boolean;
  embedProxyUrl?: string;
  embedSandbox?: boolean;
};

function sourcesMatchInPlaylist(needle: PlayerSource, item: PlayerSource): boolean {
  if (needle.kind !== item.kind) return false;
  if (needle.kind === "series") return needle.url === item.url;
  return needle.id === item.id;
}

/**
 * Optional playlist for flip navigation: live channels or series episodes.
 */
export type PlayerPlaylist =
  | { kind: "live"; items: PlayerSource[] }
  | { kind: "series"; items: PlayerSource[] };

export type PlayerFlipOptions = {
  /** Skip live zap debounce (toolbar buttons / explicit OK on a flip control). */
  immediate?: boolean;
};

type PlayerState = {
  current: PlayerSource | null;
  open: boolean;
  playlist: PlayerPlaylist | null;
  /** Index of `current` inside the playlist, or -1 if not in one. */
  index: number;
  play: (s: PlayerSource, opts?: { playlist?: PlayerPlaylist }) => void;
  /** Advance to the next fallback URL for the current title (admin resolver). */
  tryNextPlaybackFallback: () => boolean;
  /** Manual wrap: next catalog provider server (Sources mode). */
  switchCatalogProviderServer: () => boolean;
  flip: (delta: number, opts?: PlayerFlipOptions) => void;
  close: () => void;
};

function resolvePlaylistIndex(state: PlayerState): number {
  const { playlist, index, current } = state;
  if (!playlist || playlist.items.length === 0) return -1;
  if (
    index >= 0 &&
    index < playlist.items.length &&
    (!current || sourcesMatchInPlaylist(current, playlist.items[index]!))
  ) {
    return index;
  }
  if (current) {
    const found = playlist.items.findIndex((p) =>
      sourcesMatchInPlaylist(current, p)
    );
    if (found >= 0) return found;
  }
  return -1;
}

const LIVE_FLIP_DEBOUNCE_MS =
  typeof navigator !== "undefined"
    ? liveChannelFlipDebounceMs(navigator.userAgent)
    : 280;
let liveFlipDebounceTimer: ReturnType<typeof setTimeout> | null = null;
let pendingLiveFlipDelta = 0;

function clearLiveFlipTimer(): void {
  if (liveFlipDebounceTimer) {
    clearTimeout(liveFlipDebounceTimer);
    liveFlipDebounceTimer = null;
  }
}

function clearLiveFlipDebounce(): void {
  clearLiveFlipTimer();
  pendingLiveFlipDelta = 0;
}

function applyPendingLiveFlip(
  set: (
    partial:
      | Partial<PlayerState>
      | ((state: PlayerState) => Partial<PlayerState>)
  ) => void,
  get: () => PlayerState
): void {
  const state = get();
  const { playlist } = state;
  if (!playlist || playlist.items.length === 0) {
    pendingLiveFlipDelta = 0;
    return;
  }
  const index = resolvePlaylistIndex(state);
  if (index < 0) {
    pendingLiveFlipDelta = 0;
    return;
  }
  const n = playlist.items.length;
  const next = ((index + pendingLiveFlipDelta) % n + n) % n;
  pendingLiveFlipDelta = 0;
  set({ current: playlist.items[next], index: next });
}

function applyFlipDelta(
  set: (
    partial:
      | Partial<PlayerState>
      | ((state: PlayerState) => Partial<PlayerState>)
  ) => void,
  get: () => PlayerState,
  delta: number
): void {
  const state = get();
  const { playlist } = state;
  if (!playlist || playlist.items.length === 0) return;
  const index = resolvePlaylistIndex(state);
  if (index < 0) return;
  const n = playlist.items.length;
  const next = ((index + delta) % n + n) % n;
  set({ current: playlist.items[next], index: next });
}

export const usePlayer = create<PlayerState>((set, get) => ({
  current: null,
  open: false,
  playlist: null,
  index: -1,
  play: (s, opts) => {
    clearLiveFlipDebounce();
    const playlist = opts?.playlist ?? null;
    let index = -1;
    if (playlist) {
      index = playlist.items.findIndex((p) => sourcesMatchInPlaylist(s, p));
    }
    trackStreamStarted(s.kind === "movie" ? "vod" : s.kind);
    set({ current: s, open: true, playlist, index });
  },
  tryNextPlaybackFallback: () => {
    const { current } = get();
    const queue = current?.playbackFallbacks;
    if (!current || !queue?.length) return false;
    const [next, ...rest] = queue;
    const servers = current.catalogProviderServers;
    const nextIndex =
      servers && servers.length > 0
        ? Math.min(
            servers.length - 1,
            (current.catalogProviderIndex ?? 0) + 1
          )
        : current.catalogProviderIndex;
    set({
      current: {
        ...current,
        url: next.url,
        sourceLabel: next.sourceLabel,
        containerExt: next.containerExt ?? current.containerExt,
        embedPlayback: next.embedPlayback ?? false,
        embedProxyUrl: next.embedProxyUrl,
        embedSandbox: next.embedSandbox ?? current.embedSandbox,
        playbackFallbacks: rest,
        catalogProviderIndex: nextIndex,
      },
    });
    return true;
  },
  switchCatalogProviderServer: () => {
    const { current } = get();
    const servers = current?.catalogProviderServers;
    if (!current || !servers || servers.length < 2) return false;
    const nextIdx = ((current.catalogProviderIndex ?? 0) + 1) % servers.length;
    const next = servers[nextIdx]!;
    const autoRemaining = servers.slice(nextIdx + 1);
    set({
      current: {
        ...current,
        url: next.url,
        sourceLabel: next.sourceLabel,
        containerExt: next.containerExt ?? current.containerExt,
        embedPlayback: next.embedPlayback ?? false,
        embedProxyUrl: next.embedProxyUrl,
        embedSandbox: next.embedSandbox ?? true,
        catalogProviderIndex: nextIdx,
        playbackFallbacks: autoRemaining,
      },
    });
    return true;
  },
  flip: (delta, opts) => {
    const { playlist, open } = get();
    if (!playlist || playlist.items.length === 0) return;
    if (resolvePlaylistIndex(get()) < 0) return;
    if (playlist.kind === "live" && open && !opts?.immediate) {
      pendingLiveFlipDelta += delta;
      clearLiveFlipTimer();
      liveFlipDebounceTimer = setTimeout(() => {
        liveFlipDebounceTimer = null;
        applyPendingLiveFlip(set, get);
      }, LIVE_FLIP_DEBOUNCE_MS);
      return;
    }
    applyFlipDelta(set, get, delta);
  },
  close: () => {
    clearLiveFlipDebounce();
    set({ open: false });
  },
}));
