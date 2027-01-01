import { auth } from "@/auth";
import {
  SESSION_COOKIE_NAME,
  decodeSessionCookiePayload,
} from "@/lib/auth-session-cookie";
import { resolveCanUseStreamSources } from "@/lib/stream-sources/grants";
import { resolveSourcesModeActive } from "@/lib/stream-sources/mode";
import { catalogHeroPreloadFromUrl } from "@/lib/catalog-hero-image";
import { pickCatalogBillboardSlides } from "@/lib/catalog-billboard";
import { loadRound2PerfMovieShelves } from "@/lib/round2-perf-home-initial";
import { buildCatalogSourcesShelves } from "@/lib/stream-sources/catalog-browse";
import { loadSourcesHomePersonalPrefs } from "@/lib/sources-home-personal-server";
import type { CatalogSourcesShelvesPayload } from "@/lib/sources-home-initial";
import { cookies } from "next/headers";
import { MoviesPageClient } from "./MoviesPageClient";

export default async function MoviesPage() {
  if (process.env.ROUND2_PERF_FAKE_INITIAL === "1") {
    const initialMovieShelves = loadRound2PerfMovieShelves();
    const billboardPool = initialMovieShelves.trending.map((item) => ({
      id: item.imdbId as unknown as number,
      href: `/app/movies/${item.imdbId}`,
      poster: item.poster,
      title: item.title,
      subtitle: item.year,
      rating: item.rating,
    }));
    const slide = pickCatalogBillboardSlides([billboardPool])[0];
    const heroPreload = catalogHeroPreloadFromUrl(slide?.backdrop ?? slide?.poster);
    return (
      <>
        {heroPreload ? (
          <link
            rel="preload"
            as="image"
            href={heroPreload.href}
            imageSrcSet={heroPreload.imageSrcSet}
            imageSizes={heroPreload.imageSizes}
            fetchPriority="high"
          />
        ) : null}
        <MoviesPageClient
          initialSourcesMode
          initialPersonal={{
            resolved: true,
            favorites: [],
            recents: [],
            vodResumeSec: {},
            hasContinueRow: false,
            hasContinueMovieRow: false,
            hasMyListRow: false,
          }}
          initialMovieShelves={initialMovieShelves}
        />
      </>
    );
  }
  const session = await auth();
  let initialSourcesMode = false;
  let initialPersonal;
  let initialMovieShelves: CatalogSourcesShelvesPayload | undefined;
  let heroPreload;
  if (session?.user?.id) {
    const [canUse, sourcesMode] = await Promise.all([
      resolveCanUseStreamSources(session),
      resolveSourcesModeActive(session),
    ]);
    initialSourcesMode = Boolean(canUse && sourcesMode);
    if (initialSourcesMode) {
      const jar = await cookies();
      const creds = decodeSessionCookiePayload(
        jar.get(SESSION_COOKIE_NAME)?.value ?? ""
      );
      const [personal, movieShelves] = await Promise.all([
        loadSourcesHomePersonalPrefs(session.user.id, creds ?? undefined),
        buildCatalogSourcesShelves("movie", "US"),
      ]);
      initialPersonal = personal;
      initialMovieShelves = movieShelves;
      const billboardPool = movieShelves.trending.map((item) => ({
        id: item.imdbId as unknown as number,
        href: `/app/movies/${item.imdbId}`,
        poster: item.poster,
        title: item.title,
        subtitle: item.year,
        rating: item.rating,
      }));
      const slide = pickCatalogBillboardSlides([billboardPool])[0];
      const rawBackdrop = slide?.backdrop ?? slide?.poster;
      heroPreload = catalogHeroPreloadFromUrl(rawBackdrop);
    }
  }
  return (
    <>
      {heroPreload ? (
        <link
          rel="preload"
          as="image"
          href={heroPreload.href}
          imageSrcSet={heroPreload.imageSrcSet}
          imageSizes={heroPreload.imageSizes}
          fetchPriority="high"
        />
      ) : null}
      <MoviesPageClient
        initialSourcesMode={initialSourcesMode}
        initialPersonal={initialPersonal}
        initialMovieShelves={initialMovieShelves}
      />
    </>
  );
}