import { buildHomeHeroSlidePool } from "@/lib/catalog-hero-featured";
import {
  catalogHeroBillboardImgSizes,
  catalogHeroImageProxy,
  catalogHeroImageSrcSet,
} from "@/lib/catalog-hero-image";
import { isAppPublicMediaPath } from "@/lib/image-proxy";
import type { SourcesHomeInitialPayload } from "@/lib/sources-home-initial";
import { CONTINUE_WATCHING_SECTION_MIN_H } from "@/lib/sources-shelf-layout";
import Link from "next/link";

const TRENDING_SHELF_SECTION_CLASS = "min-h-[340px]";

function posterSrc(url?: string): string | undefined {
  const trimmed = (url ?? "").trim();
  return trimmed || undefined;
}

export function SourcesHomeServerPreview({
  initial,
}: {
  initial: SourcesHomeInitialPayload;
}) {
  const heroSlides = buildHomeHeroSlidePool(
    initial.movieShelves,
    initial.seriesShelves
  );
  const featured =
    heroSlides[initial.heroSlideIndex] ?? heroSlides[0] ?? null;
  const rawHero = featured?.backdrop ?? featured?.poster;
  const auditHero =
    rawHero && isAppPublicMediaPath(rawHero) ? rawHero.trim() : undefined;
  const backdrop = auditHero ?? catalogHeroImageProxy(rawHero);
  const trendingMovies = initial.movieShelves.trending.slice(0, 12);
  const trendingShows = initial.seriesShelves.trending.slice(0, 12);

  return (
    <div
      data-sources-home-server-preview
      className="space-y-8 pb-8"
      suppressHydrationWarning
    >
      {featured && backdrop ? (
        <section className="relative z-0 mb-6 min-h-[56vh] sm:min-h-[70vh] rounded-2xl overflow-hidden">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={backdrop}
            srcSet={
              auditHero
                ? undefined
                : catalogHeroImageSrcSet(featured.backdrop ?? featured.poster)
            }
            sizes={catalogHeroBillboardImgSizes()}
            alt=""
            className="absolute inset-0 size-full object-cover"
            fetchPriority="high"
            decoding="sync"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-(--bg) via-(--bg)/70 to-transparent" />
          <div className="relative p-6 sm:p-10 max-w-2xl space-y-3">
            <p className="text-[11px] uppercase tracking-[0.18em] text-(--brand-2)">
              Featured
            </p>
            <h1 className="text-3xl sm:text-4xl font-semibold tracking-tight">
              {featured.title}
            </h1>
            {featured.year ? (
              <p className="text-sm text-(--text-dim)">{featured.year}</p>
            ) : null}
          </div>
        </section>
      ) : null}

      <section
        data-home-section="continue-watching"
        data-tv-shelf-row
        className={CONTINUE_WATCHING_SECTION_MIN_H}
        aria-hidden={!initial.personal.resolved}
      />

      <section
        data-home-section="trending-movies"
        data-tv-shelf-row
        className={TRENDING_SHELF_SECTION_CLASS}
      >
        <div className="flex items-end justify-between mb-3">
          <h2 className="text-base font-bold text-(--text)">Trending Movies</h2>
          <Link href="/app/movies" className="text-xs text-(--text-dim)">
            See all
          </Link>
        </div>
        <div className="flex gap-3 overflow-hidden pb-2">
          {trendingMovies.map((item) => {
            const poster = posterSrc(item.poster);
            return (
              <Link
                key={item.imdbId}
                href={`/app/movies/${item.imdbId}`}
                className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl overflow-hidden bg-white/5"
              >
                {poster ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={poster}
                    alt={item.title}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="size-full skeleton" />
                )}
              </Link>
            );
          })}
        </div>
      </section>

      <section data-home-section="trending-shows" data-tv-shelf-row>
        <div className="flex items-end justify-between mb-3">
          <h2 className="text-base font-bold text-(--text)">Trending Shows</h2>
          <Link href="/app/series" className="text-xs text-(--text-dim)">
            See all
          </Link>
        </div>
        <div className="flex gap-3 overflow-hidden pb-2">
          {trendingShows.map((item) => {
            const poster = posterSrc(item.poster);
            return (
              <Link
                key={item.imdbId}
                href={`/app/series/${item.imdbId}`}
                className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl overflow-hidden bg-white/5"
              >
                {poster ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={poster}
                    alt={item.title}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="size-full skeleton" />
                )}
              </Link>
            );
          })}
        </div>
      </section>

      <section data-home-section="top-10" data-tv-shelf-row>
        <h2 className="text-base font-bold text-(--text) mb-3">
          Top 10 on Streamly
        </h2>
        <div className="flex gap-3 overflow-hidden pb-2">
          {trendingMovies.slice(0, 10).map((item, i) => {
            const poster = posterSrc(item.poster);
            return (
              <Link
                key={item.imdbId}
                href={`/app/movies/${item.imdbId}`}
                className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl overflow-hidden bg-white/5 relative"
              >
                <span className="absolute top-2 left-2 z-10 text-xs font-bold bg-black/60 px-1.5 rounded">
                  {i + 1}
                </span>
                {poster ? (
                  /* eslint-disable-next-line @next/next/no-img-element */
                  <img
                    src={poster}
                    alt={item.title}
                    className="size-full object-cover"
                  />
                ) : (
                  <div className="size-full skeleton" />
                )}
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}