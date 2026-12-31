import { extractYear, normalizeDiscoveryTitle } from "@/lib/discovery/normalize-title";
import { titleSimilarity } from "@/lib/vod-metadata/title-similarity";

const MATCH_THRESHOLD = 0.72;

export type CinemetaSearchHit = {
  id: string;
  type: string;
  name: string;
  year?: string;
  releaseInfo?: string;
};

export function isCatalogImdbRouteId(raw: string | null | undefined): boolean {
  const v = String(raw ?? "").trim().toLowerCase();
  return /^tt\d{5,}$/.test(v);
}

export function parseCatalogImdbRouteId(
  raw: string | null | undefined
): string | null {
  if (!isCatalogImdbRouteId(raw)) return null;
  return normalizeImdbId(raw);
}

export function normalizeImdbId(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  if (!/^tt\d{5,}$/i.test(t)) return null;
  return t.toLowerCase();
}

export function normalizeTmdbId(raw: string | null | undefined): string | null {
  if (raw == null) return null;
  const t = String(raw).trim();
  if (!/^\d+$/.test(t) || t === "0") return null;
  return t;
}

export function pickCinemetaSearchHit(
  title: string,
  year: string | null | undefined,
  hits: CinemetaSearchHit[]
): CinemetaSearchHit | null {
  const wantYear = extractYear(year) ?? extractYear(title);
  const normalized = normalizeDiscoveryTitle(title);
  let best: { hit: CinemetaSearchHit; score: number } | null = null;
  for (const hit of hits) {
    const hitName = (hit.name || "").trim();
    if (!hitName) continue;
    const hitNorm = normalizeDiscoveryTitle(hitName);
    let sim = titleSimilarity(normalized, hitNorm);
    const hitYear =
      extractYear(hit.year) ??
      extractYear(hit.releaseInfo) ??
      extractYear(hitName);
    if (wantYear && hitYear) {
      if (wantYear === hitYear) sim += 0.12;
      else sim -= 0.35;
    }
    if (!best || sim > best.score) best = { hit, score: sim };
  }
  if (!best || best.score < MATCH_THRESHOLD) return null;
  return best.hit;
}