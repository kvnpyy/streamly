import { buildImageProxy } from "@/lib/image-proxy";
import { tmdbProfileForHeroViewport, tmdbSizedImageUrl } from "@/lib/tmdb-image-size";

export function catalogHeroBackdropProxies(
  url?: string | null
): { w780: string; w1280: string } | undefined {
  const trimmed = (url ?? "").trim();
  if (!trimmed) return undefined;
  const w780 = buildImageProxy(tmdbSizedImageUrl(trimmed, "w780"));
  const w1280 = buildImageProxy(tmdbSizedImageUrl(trimmed, "w1280"));
  if (!w780?.trim() || !w1280?.trim()) return undefined;
  return { w780, w1280 };
}

export function catalogHeroImageSrcSet(url?: string | null): string | undefined {
  const pair = catalogHeroBackdropProxies(url);
  if (!pair) return undefined;
  return `${pair.w780} 780w, ${pair.w1280} 1280w`;
}

export function catalogHeroImageProxy(
  url?: string | null,
  viewportWidth = typeof window !== "undefined" ? window.innerWidth : 1440
): string | undefined {
  const pair = catalogHeroBackdropProxies(url);
  if (!pair) return undefined;
  const profile = tmdbProfileForHeroViewport(viewportWidth);
  return profile === "w780" ? pair.w780 : pair.w1280;
}

export function catalogHeroPreloadFromUrl(
  url?: string | null
): { href: string; imageSrcSet: string; imageSizes: string } | undefined {
  const pair = catalogHeroBackdropProxies(url);
  if (!pair) return undefined;
  return {
    href: pair.w1280,
    imageSrcSet: `${pair.w780} 780w, ${pair.w1280} 1280w`,
    imageSizes: "100vw",
  };
}