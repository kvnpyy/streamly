import { LandingScreenshotFrame } from "@/components/landing/LandingScreenshotFrame";
import { LandingSectionEyebrow } from "@/components/landing/LandingSectionEyebrow";
import type { LandingScreenshot } from "@/lib/landing-screenshots";

export type LandingPreviewItem = {
  shot: LandingScreenshot;
  frame?: "browser" | "tv" | "plain";
  caption: string;
  attribution?: string;
};

type LandingPreviewStripProps = {
  eyebrow?: string;
  heading: string;
  items: readonly LandingPreviewItem[];
};

export function LandingPreviewStrip({ eyebrow, heading, items }: LandingPreviewStripProps) {
  return (
    <section className="max-w-6xl mx-auto px-4 sm:px-6 py-14 sm:py-16" aria-labelledby="preview-strip-heading">
      {eyebrow ? <LandingSectionEyebrow>{eyebrow}</LandingSectionEyebrow> : null}
      <h2
        id="preview-strip-heading"
        className="text-xl sm:text-2xl font-semibold text-(--text) mb-8 text-balance"
      >
        {heading}
      </h2>
      <ul className={items.length > 1 ? "grid gap-8 sm:grid-cols-2" : "max-w-2xl"}>
        {items.map((item) => (
          <li key={item.shot.src}>
            <LandingScreenshotFrame
              shot={item.shot}
              frame={item.frame ?? "browser"}
              caption={item.caption}
              attribution={item.attribution}
            />
          </li>
        ))}
      </ul>
    </section>
  );
}