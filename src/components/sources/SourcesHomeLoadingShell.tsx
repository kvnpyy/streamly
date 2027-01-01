import { CONTINUE_WATCHING_SECTION_MIN_H } from "@/lib/sources-shelf-layout";

const TRENDING_SHELF_SECTION_CLASS = "min-h-[340px]";

export function SourcesHomeLoadingShell() {
  return (
    <div className="space-y-8 pb-8" aria-busy="true">
      <div className="min-h-[56vh] sm:min-h-[70vh] rounded-2xl skeleton" />
      <section
        data-home-section="continue-watching"
        data-tv-shelf-row
        className={CONTINUE_WATCHING_SECTION_MIN_H}
        aria-hidden
      >
        <div className="h-5 w-40 rounded-md skeleton mb-3" />
        <div className="flex gap-3 overflow-hidden pb-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div
              key={i}
              className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl skeleton"
            />
          ))}
        </div>
      </section>
      <section
        data-home-section="trending-movies"
        data-tv-shelf-row
        className={TRENDING_SHELF_SECTION_CLASS}
        aria-hidden
      >
        <div className="flex items-end justify-between mb-3">
          <div className="h-5 w-40 rounded-md skeleton" />
          <div className="h-4 w-14 rounded skeleton" />
        </div>
        <div className="flex gap-3 overflow-hidden pb-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl skeleton"
            />
          ))}
        </div>
      </section>
      <section data-home-section="top-10" data-tv-shelf-row aria-hidden>
        <div className="h-5 w-48 rounded-md skeleton mb-3" />
        <div className="flex gap-3 overflow-hidden pb-2">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="shrink-0 w-[clamp(6.75rem,30vw,10rem)] aspect-[2/3] rounded-xl skeleton"
            />
          ))}
        </div>
      </section>
    </div>
  );
}