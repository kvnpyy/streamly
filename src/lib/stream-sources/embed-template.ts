import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";

export type EmbedFillContext = {
  imdbId: string;
  tmdbId?: string | null;
  season?: number;
  episode?: number;
};

const PLACEHOLDER_PROBE: Record<string, string> = {
  "{tmdbId}": "550",
  "{tmdb_id}": "550",
  "{imdbId}": "tt0000001",
  "{imdb_id}": "tt0000001",
  "{season}": "1",
  "{episode}": "1",
  "{autoplay}": "1",
  "{muted}": "0",
};

const OPTIONAL_PREF_PLACEHOLDERS = new Set(["{autoplay}", "{muted}"]);

export function normalizeEmbedTemplateAliases(template: string): string {
  return template
    .replaceAll("{tmdb_id}", "{tmdbId}")
    .replaceAll("{imdb_id}", "{imdbId}");
}

function plainInteger(value: number | undefined): string | null {
  if (value == null || !Number.isInteger(value) || value < 0) return null;
  return String(value);
}

function numericTmdbId(value: string | null | undefined): string | null {
  const id = value?.trim() ?? "";
  return /^\d+$/.test(id) ? id : null;
}

export function embedPathAndQuery(url: string): string {
  const match = url.match(/^https?:\/\/[^/?#]+([^#]*)/i);
  if (!match) return "";
  return match[1] || "/";
}

export function applyEmbedPreferencePlaceholders(
  url: string,
  prefs: { autoplay: boolean; muted: boolean }
): string {
  return url
    .replaceAll("{autoplay}", prefs.autoplay ? "1" : "0")
    .replaceAll("{muted}", prefs.muted ? "1" : "0");
}

/** Validate admin URL templates — http/https only, safe after placeholder substitution. */
export function parseHttpOrHttpsUrlTemplate(raw: string): string | null {
  const template = raw.trim();
  if (!template) return null;
  if (/[\u0000-\u001f\u007f]/.test(template)) return null;
  if (
    /^\s*javascript:/i.test(template) ||
    /^\s*data:/i.test(template) ||
    /^\s*blob:/i.test(template)
  ) {
    return null;
  }
  let probe = normalizeEmbedTemplateAliases(template);
  for (const [token, sample] of Object.entries(PLACEHOLDER_PROBE)) {
    probe = probe.replaceAll(token, sample);
  }
  let parsed: URL;
  try {
    parsed = new URL(probe);
  } catch {
    return null;
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
  if (parsed.username || parsed.password) return null;
  const host = parsed.hostname.trim();
  if (!host || host.includes("@")) return null;
  return template.slice(0, 500);
}

export function fillEmbedPlayerTemplate(
  template: string,
  ctx: EmbedFillContext
): string | null {
  const normalized = normalizeEmbedTemplateAliases(template);
  const imdbId = ctx.imdbId.trim();
  if (!imdbId) return null;
  const needsTmdb = normalized.includes("{tmdbId}");
  const needsImdb = normalized.includes("{imdbId}");
  const needsSeason = normalized.includes("{season}");
  const needsEpisode = normalized.includes("{episode}");
  const tmdbId = numericTmdbId(ctx.tmdbId);
  if (needsTmdb && !tmdbId) return null;
  if (needsImdb && !imdbId) return null;
  const season = plainInteger(ctx.season);
  const episode = plainInteger(ctx.episode);
  if (needsSeason && season == null) return null;
  if (needsEpisode && episode == null) return null;

  let out = normalized;
  if (needsTmdb) out = out.replaceAll("{tmdbId}", tmdbId!);
  if (needsImdb) out = out.replaceAll("{imdbId}", encodeURIComponent(imdbId));
  if (needsSeason) out = out.replaceAll("{season}", season!);
  if (needsEpisode) out = out.replaceAll("{episode}", episode!);

  const leftovers = out.match(/\{[A-Za-z0-9_]+\}/g) ?? [];
  if (leftovers.some((token) => !OPTIONAL_PREF_PLACEHOLDERS.has(token))) return null;

  try {
    const u = new URL(out.replaceAll("{autoplay}", "1").replaceAll("{muted}", "0"));
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
  } catch {
    return null;
  }
  if (process.env.NODE_ENV === "development") {
    console.info(
      JSON.stringify({ event: "embed_url_built", path: embedPathAndQuery(out) })
    );
  }
  return out;
}

export function pickEmbedTemplate(
  movieTemplate: string | undefined,
  tvTemplate: string | undefined,
  ref: Pick<CatalogPlaybackRef, "kind">
): string | null {
  const template = ref.kind === "movie" ? movieTemplate : tvTemplate;
  if (!template?.trim()) return null;
  return template.trim();
}
