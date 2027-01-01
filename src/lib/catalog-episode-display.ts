export function formatCatalogEpisodeAirDate(released?: string): string | null {
  if (!released?.trim()) return null;
  const raw = released.trim();
  const stamp = raw.includes("T") ? raw : `${raw.slice(0, 10)}T12:00:00`;
  try {
    const dt = new Date(stamp);
    if (Number.isNaN(dt.getTime())) return raw.slice(0, 10);
    return dt.toLocaleDateString(undefined, {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  } catch {
    return raw.slice(0, 10);
  }
}

export function catalogEpisodeDateShowsIsoT(formatted: string | null): boolean {
  return formatted != null && formatted.includes("T");
}