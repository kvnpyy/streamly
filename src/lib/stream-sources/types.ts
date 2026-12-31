export type StreamSourceProtocol = "stremio_addon" | "json_template";

export type AdminStreamSource = {
  id: string;
  name: string;
  enabled: boolean;
  /** HTTPS origin only — no path for stremio addon (manifest at /manifest.json). */
  baseUrl: string;
  protocol: StreamSourceProtocol;
  /** Used when protocol is json_template — must include {type} and {id}. */
  streamUrlTemplate?: string;
  sortOrder: number;
};

export type ResolvedPlaybackStream = {
  url: string;
  sourceId: string;
  sourceName: string;
  qualityScore: number;
  latencyMs: number;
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