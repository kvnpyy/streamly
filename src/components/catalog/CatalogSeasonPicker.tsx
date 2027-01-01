"use client";

import { cn } from "@/lib/utils";

type CatalogSeasonPickerProps = {
  seasons: string[];
  value: string;
  onChange: (season: string) => void;
  className?: string;
};

export function CatalogSeasonPicker({
  seasons,
  value,
  onChange,
  className,
}: CatalogSeasonPickerProps) {
  if (seasons.length === 0) return null;

  return (
    <div
      data-catalog-season-picker
      className={cn("flex flex-wrap gap-2", className)}
      role="tablist"
      aria-label="Season"
    >
      {seasons.map((s) => (
        <button
          key={s}
          type="button"
          role="tab"
          data-tv-card-root
          aria-selected={s === value}
          onClick={() => onChange(s)}
          className={cn(
            "min-h-11 px-4 rounded-xl text-sm font-medium border transition-colors focus-ring",
            s === value
              ? "bg-(--brand)/20 border-(--brand)/50 text-(--text)"
              : "bg-white/5 border-white/10 text-(--text-dim) hover:bg-white/10"
          )}
        >
          Season {s}
        </button>
      ))}
    </div>
  );
}