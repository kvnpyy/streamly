"use client";

import { cn } from "@/lib/utils";
import { BookOpen, Grid3x3 } from "lucide-react";
import { useCallback, useRef } from "react";

type LiveGuideCoverageToggleProps = {
  showAllChannels: boolean;
  onChange: (showAll: boolean) => void;
  className?: string;
  /** TV remote focus ring */
  tvFocus?: boolean;
};

/** Toggle between guide-covered channels (default) and the full catalog. */
export function LiveGuideCoverageToggle({
  showAllChannels,
  onChange,
  className,
  tvFocus = false,
}: LiveGuideCoverageToggleProps) {
  const guideOnly = !showAllChannels;
  const withGuideRef = useRef<HTMLButtonElement>(null);
  const showAllRef = useRef<HTMLButtonElement>(null);

  const onGroupKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault();
    if (e.key === "ArrowRight") {
      showAllRef.current?.focus();
    } else {
      withGuideRef.current?.focus();
    }
  }, []);

  return (
    <div
      className={cn("flex items-center gap-2", className)}
      role="group"
      aria-label="Channel guide filter"
      onKeyDown={onGroupKeyDown}
    >
      <button
        ref={withGuideRef}
        type="button"
        aria-pressed={guideOnly}
        data-tv-card-root={tvFocus ? true : undefined}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors focus-ring",
          guideOnly
            ? "bg-primary text-primary-foreground shadow-sm"
            : "bg-muted/60 text-muted-foreground hover:bg-muted"
        )}
        onClick={() => onChange(false)}
      >
        <BookOpen className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
        With guide
      </button>
      <button
        ref={showAllRef}
        type="button"
        aria-pressed={showAllChannels}
        data-tv-card-root={tvFocus ? true : undefined}
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-medium transition-colors focus-ring",
          showAllChannels
            ? "bg-primary text-primary-foreground shadow-sm"
            : "bg-muted/60 text-muted-foreground hover:bg-muted"
        )}
        onClick={() => onChange(true)}
      >
        <Grid3x3 className="h-4 w-4 shrink-0 opacity-90" aria-hidden />
        Show all channels
      </button>
    </div>
  );
}