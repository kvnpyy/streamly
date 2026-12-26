import { LandingScreenshotFrame } from "@/components/landing/LandingScreenshotFrame";
import { LANDING_SHOWCASE_ITEMS } from "@/lib/landing-screenshots";

export function LandingAppShowcase() {
  return (
    <section
      id="showcase"
      className="scroll-mt-20 border-y border-white/8"
      aria-labelledby="showcase-heading"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 sm:py-12">
        <h2
          id="showcase-heading"
          className="text-xl sm:text-2xl lg:text-[1.65rem] font-semibold text-(--text) mb-2 text-balance"
        >
          Screenshots from the app
        </h2>
        <p className="text-(--text-dim) text-sm sm:text-base mb-8 max-w-2xl leading-relaxed">
          Live channels, VOD shelves, in-tab playback, and TV layouts after you sign in.
        </p>
        <ul className="grid gap-6 sm:gap-8 sm:grid-cols-2">
          {LANDING_SHOWCASE_ITEMS.map((item) => (
            <li key={item.shot.src}>
              <LandingScreenshotFrame
                shot={item.shot}
                frame={item.frame}
                caption={item.caption}
                attribution={"attribution" in item ? item.attribution : undefined}
              />
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}