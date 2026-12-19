import type { LandingScreenshot } from "@/lib/landing-screenshots";
import { cn } from "@/lib/utils";
import Image from "next/image";

type LandingScreenshotFrameProps = {
  shot: LandingScreenshot;
  frame?: "browser" | "tv" | "plain";
  caption?: string;
  attribution?: string;
  className?: string;
  priority?: boolean;
};

export function LandingScreenshotFrame({
  shot,
  frame = "browser",
  caption,
  attribution,
  className,
  priority,
}: LandingScreenshotFrameProps) {
  return (
    <figure className={cn("group", className)}>
      <div
        className={cn(
          "relative overflow-hidden",
          frame !== "plain" &&
            "shadow-[0_24px_80px_rgba(0,0,0,0.55),inset_0_1px_0_rgba(255,255,255,0.06)] ring-1 ring-white/5",
          frame === "browser" &&
            "rounded-2xl border border-white/12 bg-[#0b0d14]/95",
          frame === "tv" &&
            "rounded-3xl border border-white/14 bg-[#050608] p-2 sm:p-3"
        )}
      >
        {frame === "browser" ? (
          <div className="flex items-center gap-2 px-3.5 py-2.5 border-b border-white/8 bg-white/[0.04]">
            <div className="flex gap-1.5 shrink-0" aria-hidden>
              <span className="size-2 rounded-full bg-[#ff5f57]/90" />
              <span className="size-2 rounded-full bg-[#febc2e]/90" />
              <span className="size-2 rounded-full bg-[#28c840]/90" />
            </div>
            <span className="text-[10px] sm:text-[11px] text-(--text-muted) font-medium truncate flex-1 text-center sm:text-left">
              iptvwebplayer.org
            </span>
          </div>
        ) : null}
        <div
          className={cn(
            frame === "tv" && "rounded-[18px] overflow-hidden border border-white/10 bg-black"
          )}
        >
          <Image
            src={shot.src}
            alt={shot.alt}
            width={shot.width}
            height={shot.height}
            className="w-full h-auto block"
            sizes="(max-width: 1024px) 100vw, 50vw"
            priority={priority}
          />
        </div>
      </div>
      {caption ? (
        <figcaption className="mt-3 text-sm text-(--text-dim) text-center sm:text-left leading-snug">
          {caption}
        </figcaption>
      ) : null}
      {attribution ? (
        <p className="mt-1.5 text-[11px] text-(--text-muted) text-center sm:text-left">
          {attribution}
        </p>
      ) : null}
    </figure>
  );
}