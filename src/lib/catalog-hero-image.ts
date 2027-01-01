import { buildImageProxy } from "@/lib/image-proxy";
import { tmdbProfileForHeroViewport, tmdbSizedImageUrl } from "@/lib/tmdb-image-size";

export function catalogHeroImageProxy(
  url?: string | null,
  viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1440
): string | undefined {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return undefined;
  const profile = tmdbProfileForHeroViewport(viewportWidth);
  const sized = tmdbSizedImageUrl(trimmed, profile);
  return buildImageProxy(sized);
}