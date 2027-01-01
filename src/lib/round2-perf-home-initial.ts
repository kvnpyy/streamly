import "server-only";

import {
  buildHomeHeroSlidePool,
  featuredHeroNonceForRequest,
  pickFeaturedHeroIndex,
} from "@/lib/catalog-hero-featured";
import { catalogHeroPreloadFromUrl } from "@/lib/catalog-hero-image";
import type { SourcesHomeInitialPayload } from "@/lib/sources-home-initial";
import type { CatalogSourcesBrowseItem } from "@/lib/stream-sources/types";

const ROUND2_HERO_BACKDROP = "/audit-fixtures/hero-w1280.jpg";

function item(i: number, title: string): CatalogSourcesBrowseItem {
  const imdbId = `tt680000${i}`;
  const poster =
    i === 1
      ? ROUND2_HERO_BACKDROP
      : `/audit-fixtures/poster-${String((i % 12) + 1).padStart(2, "0")}.png`;
  return {
    imdbId,
    title,
    year: "2024",
    poster,
    rating: "8.1",
  };
}

function shelves(): SourcesHomeInitialPayload["movieShelves"] {
  const trending = [1, 2, 3, 4, 5, 6].map((n) => item(n, `Audit Title ${n}`));
  return {
    trending,
    top: trending.slice(0, 4),
    genreShelves: [
      { genre: "Action", items: trending.slice(0, 6) },
      { genre: "Comedy", items: trending.slice(2, 8) },
    ],
  };
}

export function loadRound2PerfSourcesHomeInitial(): SourcesHomeInitialPayload {
  const movieShelves = shelves();
  const seriesShelves = shelves();
  const heroPool = buildHomeHeroSlidePool(movieShelves, seriesShelves);
  const heroSlideIndex = pickFeaturedHeroIndex(
    heroPool.length,
    featuredHeroNonceForRequest()
  );
  const featured = heroPool[heroSlideIndex];
  const heroPreload = catalogHeroPreloadFromUrl(
    featured?.backdrop ?? featured?.poster ?? ROUND2_HERO_BACKDROP
  );
  return {
    movieShelves,
    seriesShelves,
    personal: {
      resolved: true,
      favorites: [],
      recents: [],
      vodResumeSec: {},
      hasContinueRow: false,
      hasContinueMovieRow: false,
      hasMyListRow: false,
    },
    heroSlideIndex,
    heroPreload,
  };
}

export function loadRound2PerfMovieShelves() {
  return shelves();
}