export type StreamSourceProtocol =
  | "stremio_addon"
  | "json_template"
  | "embed_player";

export type AdminStreamSource = {
  id: string;
  name: string;
  enabled: boolean;
  /** HTTPS origin only — no path for stremio addon (manifest at /manifest.json). */
  baseUrl: string;
  protocol: StreamSourceProtocol;
  /** Used when protocol is json_template — must include {type} and {id}. */
  streamUrlTemplate?: string;
  /** Embed player — movie page URL template ({tmdbId}, {imdbId}, …). */
  embedMovieUrlTemplate?: string;
  /** Embed player — TV episode page URL template ({season}, {episode}, …). */
  embedTvUrlTemplate?: string;
  sortOrder: number;
};

export type ResolvedPlaybackStream = {
  url: string;
  sourceId: string;
  sourceName: string;
  qualityScore: number;
  latencyMs: number;
  /** Browser loads this URL in a sandboxed iframe (not proxied). */
  embed?: boolean;
  /** Per-provider iframe sandbox (video providers). */
  embedSandbox?: boolean;
};

export type CatalogPlaybackRef = {
  kind: "movie" | "series";
  imdbId: string;
  season?: number;
  episode?: number;
};

export type StreamSourcesAccessPayload = {
  canUse: boolean;
  sourcesMode: boolean;
  grantedSources: Array<{ id: string; name: string }>;
  iptvFallbackEnabled: boolean;
  braveEmbedProxyEnabled?: boolean;
};

export type CatalogSourcesBrowseItem = {
  imdbId: string;
  title: string;
  year?: string;
  poster?: string;
  rating?: string;
};

export type StreamSourceGrantView = {
  userId: string;
  email: string;
  name: string | null;
  grantedByUserId: string;
  grantedByEmail: string;
  grantedAt: string;
};