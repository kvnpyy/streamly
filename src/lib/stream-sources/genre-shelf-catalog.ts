export function genreShelfCatalogSlug(genre: string): string {
  return `top/genre=${encodeURIComponent(genre)}`;
}