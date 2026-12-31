export const NO_SOURCE_MESSAGE = "No source could play this";

export type PlaybackDecision =
  | { action: "wait" }
  | { action: "play-playlist" }
  | { action: "play-resolved"; attachPlaylistFallback: boolean }
  | { action: "unavailable"; message: string };

export type ResolvedOutcome =
  | { ok: true; includesPlaylist: boolean }
  | { ok: false; reason: string }
  | null;

export function sourcesAccessReady(input: {
  sessionStatus: "loading" | "authenticated" | "unauthenticated";
  fetched: boolean;
  errored: boolean;
}): boolean {
  if (input.sessionStatus === "loading") return false;
  if (input.sessionStatus === "unauthenticated") return true;
  return input.fetched || input.errored;
}

function reasonText(reason: string): string {
  switch (reason) {
    case "no_imdb_id":
      return "this title has no IMDb ID to look up";
    case "playlist_missing":
      return "no matching title on your IPTV playlist";
    case "no_sources":
      return "no enabled source is available to your account";
    default:
      return "none of your sources returned a stream";
  }
}

export function decideCatalogPlayback(input: {
  accessReady: boolean;
  canUseSources: boolean;
  iptvFallbackEnabled: boolean;
  hasPlaylistBase: boolean;
  pick: "auto" | "source" | "playlist";
  resolved: ResolvedOutcome;
}): PlaybackDecision {
  if (!input.accessReady) return { action: "wait" };
  if (!input.canUseSources) {
    return input.hasPlaylistBase
      ? { action: "play-playlist" }
      : {
          action: "unavailable",
          message: `${NO_SOURCE_MESSAGE}: playback is not available.`,
        };
  }
  const r = input.resolved;
  if (r?.ok) {
    return {
      action: "play-resolved",
      attachPlaylistFallback:
        input.iptvFallbackEnabled &&
        input.hasPlaylistBase &&
        !r.includesPlaylist,
    };
  }
  const reason = r && !r.ok ? r.reason : "no_source_stream";
  if (input.pick !== "source" && input.iptvFallbackEnabled && input.hasPlaylistBase) {
    return { action: "play-playlist" };
  }
  const tail =
    input.pick !== "source" && !input.iptvFallbackEnabled
      ? " IPTV fallback is off."
      : "";
  return {
    action: "unavailable",
    message: `${NO_SOURCE_MESSAGE}: ${reasonText(reason)}.${tail}`,
  };
}
