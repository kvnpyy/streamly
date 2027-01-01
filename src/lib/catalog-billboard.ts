import { isAppPublicMediaPath } from "@/lib/image-proxy";
import type { MediaShelfItem } from "@/components/MediaShelf";

const AUDIT_BILLBOARD_BACKDROP = "/audit-fixtures/backdrop-hero.png";

export type CatalogBillboardSlide = {
  key: string;
  title: string;
  year?: string;
  rating?: string | number;
  poster?: string;
  backdrop?: string;
  synopsis?: string;
  genres?: string[];
  eyebrow?: string;
  detailHref: string;
  onPlay?: () => void;
  playLabel?: string;
  /** For metadata enrichment (Sources / catalog ids). */
  imdbId?: string | null;
};

const MAX_SLIDES = 8;

export function pickCatalogBillboardSlides(
  pools: MediaShelfItem[][],
  opts?: { limit?: number }
): CatalogBillboardSlide[] {
  const limit = opts?.limit ?? MAX_SLIDES;
  const seen = new Set<string>();
  const slides: CatalogBillboardSlide[] = [];

  for (const pool of pools) {
    for (const item of pool) {
      const key = `${item.href}:${item.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      const imdbMatch = item.href.match(/\/(tt\d+)\/?$/i);
      const auditArt =
        item.poster && isAppPublicMediaPath(item.poster)
          ? { poster: item.poster, backdrop: AUDIT_BILLBOARD_BACKDROP }
          : { poster: item.poster, backdrop: item.poster };
      slides.push({
        key,
        title: item.title,
        year: item.subtitle,
        rating: item.rating,
        ...auditArt,
        detailHref: item.href,
        onPlay: item.onClick,
        playLabel: item.onClick ? "Play" : "Open",
        imdbId: imdbMatch?.[1] ?? null,
        eyebrow: "Featured",
      });
      if (slides.length >= limit) return slides;
    }
  }
  return slides;
}