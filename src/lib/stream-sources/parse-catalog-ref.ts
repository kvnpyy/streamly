import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";
import { normalizeImdbId } from "@/lib/vod-metadata/match-id";

export function parseCatalogPlaybackRef(body: unknown): CatalogPlaybackRef | null {
  if (!body || typeof body !== "object") return null;
  const o = body as Record<string, unknown>;
  const kind = o.kind === "movie" || o.kind === "series" ? o.kind : null;
  const imdbId = normalizeImdbId(String(o.imdbId ?? ""));
  if (!kind || !imdbId) return null;
  const season = Number(o.season);
  const episode = Number(o.episode);
  return {
    kind,
    imdbId,
    season: Number.isFinite(season) ? Math.floor(season) : undefined,
    episode: Number.isFinite(episode) ? Math.floor(episode) : undefined,
  };
}