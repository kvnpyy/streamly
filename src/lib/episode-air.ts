/** Shared air-date gate for catalog (TMDB `released`) and IPTV episode rows. */
export function isEpisodeAired(
  airDate?: string | null,
  now: Date = new Date()
): boolean {
  const raw = airDate?.trim();
  if (!raw || /^tba$/i.test(raw)) return false;

  if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) {
    const todayUtc = now.toISOString().slice(0, 10);
    return raw <= todayUtc;
  }

  const parsed = Date.parse(raw);
  if (Number.isFinite(parsed)) {
    return parsed <= now.getTime();
  }

  return false;
}