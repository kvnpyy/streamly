import {
  httpAllowedForHost,
  mergeHttpAllowlistHosts,
} from "@/lib/video-providers/http-policy";

export const TEMPLATE_VARIABLES = [
  "media_id",
  "imdb_id",
  "tmdb_id",
  "season",
  "episode",
] as const;

export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

export type ProviderTemplateContext = {
  mediaId?: string | null;
  imdbId?: string | null;
  tmdbId?: string | null;
  season?: number;
  episode?: number;
};

const PLACEHOLDER_RE = /\{([a-z_]+)\}/g;
const PROBE_SAMPLES: Record<string, string> = {
  media_id: "550",
  imdb_id: "tt0137523",
  tmdb_id: "550",
  season: "1",
  episode: "1",
};

function plainInteger(value: number | undefined): string | null {
  if (value == null || !Number.isInteger(value) || value < 0) return null;
  return String(value);
}

function numericId(value: string | null | undefined): string | null {
  const id = value?.trim() ?? "";
  return /^\d+$/.test(id) ? id : null;
}

export function listUnknownTemplateTokens(template: string): string[] {
  const unknown: string[] = [];
  for (const match of template.matchAll(PLACEHOLDER_RE)) {
    const name = match[1];
    if (!TEMPLATE_VARIABLES.includes(name as TemplateVariable)) {
      unknown.push(`{${name}}`);
    }
  }
  return unknown;
}

export function validateProviderUrlTemplate(
  template: string,
  opts?: { httpAllowlistHosts?: string[] }
): { ok: true; template: string } | { ok: false; error: string } {
  const raw = template.trim();
  if (!raw) return { ok: false, error: "Template is required" };
  if (raw.length > 500) return { ok: false, error: "Template is too long" };
  if (/[\u0000-\u001f\u007f]/.test(raw)) {
    return { ok: false, error: "Template contains invalid characters" };
  }
  if (/^\s*javascript:/i.test(raw) || /^\s*data:/i.test(raw)) {
    return { ok: false, error: "Disallowed URL scheme" };
  }
  const unknown = listUnknownTemplateTokens(raw);
  if (unknown.length) {
    return {
      ok: false,
      error: `Unknown placeholders: ${unknown.join(", ")}`,
    };
  }
  const allowlist = mergeHttpAllowlistHosts(opts?.httpAllowlistHosts);
  let probe = raw;
  for (const [token, sample] of Object.entries(PROBE_SAMPLES)) {
    probe = probe.replaceAll(`{${token}}`, sample);
  }
  let parsed: URL;
  try {
    parsed = new URL(probe);
  } catch {
    return { ok: false, error: "Template is not a valid URL after substitution" };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, error: "URLs with credentials are not allowed" };
  }
  const host = parsed.hostname.trim();
  if (!host || host.includes("@")) {
    return { ok: false, error: "Invalid hostname" };
  }
  if (parsed.protocol === "https:") {
    return { ok: true, template: raw };
  }
  if (parsed.protocol === "http:" && httpAllowedForHost(host, allowlist)) {
    return { ok: true, template: raw };
  }
  return {
    ok: false,
    error:
      "Only https URLs are allowed (http for private/self-hosted hosts on the allowlist)",
  };
}

export function fillProviderUrlTemplate(
  template: string,
  ctx: ProviderTemplateContext
): string | null {
  const normalized = template.trim();
  if (!normalized) return null;
  const needs: Record<TemplateVariable, boolean> = {
    media_id: normalized.includes("{media_id}"),
    imdb_id: normalized.includes("{imdb_id}"),
    tmdb_id: normalized.includes("{tmdb_id}"),
    season: normalized.includes("{season}"),
    episode: normalized.includes("{episode}"),
  };

  const mediaId = numericId(ctx.mediaId ?? ctx.tmdbId);
  const tmdbId = numericId(ctx.tmdbId ?? ctx.mediaId);
  const imdbId = ctx.imdbId?.trim() ?? "";
  const season = plainInteger(ctx.season);
  const episode = plainInteger(ctx.episode);

  if (needs.media_id && !mediaId) return null;
  if (needs.tmdb_id && !tmdbId) return null;
  if (needs.imdb_id && !imdbId) return null;
  if (needs.season && season == null) return null;
  if (needs.episode && episode == null) return null;

  let out = normalized;
  if (needs.media_id) out = out.replaceAll("{media_id}", encodeURIComponent(mediaId!));
  if (needs.tmdb_id) out = out.replaceAll("{tmdb_id}", encodeURIComponent(tmdbId!));
  if (needs.imdb_id) out = out.replaceAll("{imdb_id}", encodeURIComponent(imdbId));
  if (needs.season) out = out.replaceAll("{season}", season!);
  if (needs.episode) out = out.replaceAll("{episode}", episode!);

  const unknown = listUnknownTemplateTokens(out);
  if (unknown.length) return null;

  try {
    const u = new URL(out);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    if (u.username || u.password) return null;
  } catch {
    return null;
  }
  return out;
}

export function pickProviderTemplate(
  movieTemplate: string,
  tvTemplate: string,
  kind: "movie" | "series"
): string {
  return kind === "movie" ? movieTemplate.trim() : tvTemplate.trim();
}