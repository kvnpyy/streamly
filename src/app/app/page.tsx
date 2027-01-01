import { catalogHeroPreloadFromHomeShelves } from "@/lib/catalog-hero-preload";
import { loadSourcesHomeInitial } from "@/lib/sources-home-initial";
import HomePageClient from "./HomePageClient";

export default async function HomePage() {
  const initial = await loadSourcesHomeInitial();
  const heroPreload =
    initial?.movieShelves != null
      ? catalogHeroPreloadFromHomeShelves(
          initial.movieShelves,
          initial.seriesShelves
        )
      : undefined;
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
      <HomePageClient initialMovieShelves={initial?.movieShelves} />
    </>
  );
}