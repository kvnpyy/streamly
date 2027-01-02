import "server-only";

import { auth } from "@/auth";
import {
  SESSION_COOKIE_NAME,
  decodeSessionCookiePayload,
} from "@/lib/auth-session-cookie";
import {
  buildHomeHeroSlidePool,
  featuredHeroNonceForRequest,
  pickFeaturedHeroIndex,
} from "@/lib/catalog-hero-featured";
import { catalogHeroPreloadFromUrl } from "@/lib/catalog-hero-image";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { buildCatalogSourcesShelves } from "@/lib/stream-sources/catalog-browse";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";
import { loadSourcesHomePersonalPrefs } from "@/lib/sources-home-personal-server";
import type { SourcesHomePersonalPayload } from "@/lib/sources-home-personal-types";
import { loadRound2PerfSourcesHomeInitial } from "@/lib/round2-perf-home-initial";
import { cookies } from "next/headers";

export type CatalogSourcesShelvesPayload = {
  trending: CatalogSourcesBrowseItem[];
  top: CatalogSourcesBrowseItem[];
  genreShelves: Array<{ genre: string; items: CatalogSourcesBrowseItem[] }>;
};

export type SourcesHomeInitialPayload = {
  movieShelves: CatalogSourcesShelvesPayload;
  seriesShelves: CatalogSourcesShelvesPayload;
  personal: SourcesHomePersonalPayload;
  heroSlideIndex: number;
  heroPreload?: {
    href: string;
    imageSrcSet: string;
    imageSizes: string;
  };
};

export async function loadSourcesHomeInitial(): Promise<SourcesHomeInitialPayload | null> {
  if (process.env.ROUND2_PERF_FAKE_INITIAL === "1") {
    return loadRound2PerfSourcesHomeInitial();
  }
  const session = await auth();
  if (!session?.user?.id) return null;
  const [canUse, sourcesMode] = await Promise.all([
    resolveCanUseStreamSources(session),
    resolveSourcesModeActive(session),
  ]);
  if (!canUse || !sourcesMode) return null;
  const jar = await cookies();
  const creds = decodeSessionCookiePayload(
    jar.get(SESSION_COOKIE_NAME)?.value ?? ""
  );
  const [movieShelves, seriesShelves, personal] = await Promise.all([
    buildCatalogSourcesShelves("movie", "US"),
    buildCatalogSourcesShelves("series", "US"),
    loadSourcesHomePersonalPrefs(session.user.id, creds ?? undefined),
  ]);
  const heroPool = buildHomeHeroSlidePool(movieShelves, seriesShelves);
  const heroSlideIndex = pickFeaturedHeroIndex(
    heroPool.length,
    featuredHeroNonceForRequest()
  );
  const featured = heroPool[heroSlideIndex];
  const rawBackdrop = featured?.backdrop ?? featured?.poster;
  const heroPreload = catalogHeroPreloadFromUrl(rawBackdrop);
  return {
    movieShelves,
    seriesShelves,
    personal,
    heroSlideIndex,
    heroPreload,
  };
}