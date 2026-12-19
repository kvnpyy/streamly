import { LandingScreenshotFrame } from "@/components/landing/LandingScreenshotFrame";
import { LandingSectionEyebrow } from "@/components/landing/LandingSectionEyebrow";
import { LANDING_SHOWCASE_ITEMS } from "@/lib/landing-screenshots";

export function LandingAppShowcase() {
  return (
    <section
      id="showcase"
      className="scroll-mt-24 border-y border-white/8 bg-white/[0.02]"
      aria-labelledby="showcase-heading"
    >
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <LandingSectionEyebrow>See Streamly</LandingSectionEyebrow>
        <h2
          id="showcase-heading"
          className="text-xl sm:text-2xl lg:text-[1.75rem] font-semibold text-(--text) mb-2 text-balance"
        >
          Real app UI — not marketing filler
        </h2>
        <p className="text-(--text-dim) text-sm sm:text-base mb-10 max-w-2xl">
          What you get after sign-in: live channels, VOD shelves, in-tab playback, and TV layouts.
        </p>
        <ul className="grid gap-8 sm:grid-cols-2">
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