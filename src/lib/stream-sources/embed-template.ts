import type { CatalogPlaybackRef } from "@/lib/stream-sources/types";

export type EmbedFillContext = {
  imdbId: string;
  tmdbId?: string | null;
  season?: number;
  episode?: number;
};

const PLACEHOLDER_PROBE: Record<string, string> = {
  "{tmdbId}": "550",
  "{imdbId}": "tt0000001",
  "{season}": "1",
  "{episode}": "1",
};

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
  let probe = template;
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
  const imdbId = ctx.imdbId.trim();
  if (!imdbId) return null;
  const needsTmdb = template.includes("{tmdbId}");
  const needsImdb = template.includes("{imdbId}");
  const needsSeason = template.includes("{season}");
  const needsEpisode = template.includes("{episode}");
  const tmdbId = ctx.tmdbId?.trim() || null;
  if (needsTmdb && !tmdbId) return null;
  if (needsImdb && !imdbId) return null;
  if (needsSeason && ctx.season == null) return null;
  if (needsEpisode && ctx.episode == null) return null;

  let out = template;
  if (needsTmdb) out = out.replaceAll("{tmdbId}", tmdbId!);
  if (needsImdb) out = out.replaceAll("{imdbId}", encodeURIComponent(imdbId));
  if (needsSeason) out = out.replaceAll("{season}", String(ctx.season));
  if (needsEpisode) out = out.replaceAll("{episode}", String(ctx.episode));
  try {
    const u = new URL(out);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
  } catch {
    return null;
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