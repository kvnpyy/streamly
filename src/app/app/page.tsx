import { loadSourcesHomeInitial } from "@/lib/sources-home-initial";
import HomePageClient from "./HomePageClient";

export default async function HomePage() {
  const initial = await loadSourcesHomeInitial();
  return (
    <>
      {initial?.heroPreload ? (
        <link
          rel="preload"
          as="image"
          href={initial.heroPreload}
          fetchPriority="high"
        />
      ) : null}
      <HomePageClient initialMovieShelves={initial?.movieShelves} />
    </>
  );
}