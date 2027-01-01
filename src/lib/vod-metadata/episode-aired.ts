export type EpisodeAirInfo = {
  title?: string | null;
  released?: string | null;
  firstAired?: string | null;
  air_date?: string | null;
};

function airDateValue(ep: EpisodeAirInfo): string | null {
  const raw = ep.released ?? ep.firstAired ?? ep.air_date ?? null;
  const value = raw?.trim() ?? "";
  return value || null;
}

function isPlaceholderTitle(title: string | null | undefined): boolean {
  const value = title?.trim().toLowerCase() ?? "";
  if (!value) return true;
  return value === "tba" || value === "tbd" || /^episode\s+\d+$/.test(value);
}

function dayStamp(date: Date): number {
  return Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

export function isEpisodeAired(ep: EpisodeAirInfo, now: Date = new Date()): boolean {
  const raw = airDateValue(ep);
  if (!raw) return false;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return false;
  if (isPlaceholderTitle(ep.title) && !raw) return false;
  return dayStamp(parsed) <= dayStamp(now);
}

export function airedEpisodes<T extends EpisodeAirInfo>(
  episodes: T[] | undefined,
  now: Date = new Date()
): T[] {
  return (episodes ?? []).filter((ep) => isEpisodeAired(ep, now));
}
