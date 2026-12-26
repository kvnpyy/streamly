"use client";

import { useSitePublicConfig } from "@/lib/site-public-config-context";
import { cn } from "@/lib/utils";
import { AlertTriangle, Info } from "lucide-react";

export function SiteAnnouncementBanner() {
  const { announcement } = useSitePublicConfig();
  if (!announcement?.message) return null;

  const warning = announcement.severity === "warning";

  return (
    <div
      role="status"
      className={cn(
        "border-b px-4 py-2.5 text-sm text-center leading-snug",
        warning ?
          "bg-amber-500/15 border-amber-500/30 text-amber-50"
        : "bg-(--brand)/15 border-(--brand)/25 text-(--text)"
      )}
    >
      <span className="inline-flex items-center justify-center gap-2 max-w-3xl mx-auto">
        {warning ?
          <AlertTriangle className="size-4 shrink-0 opacity-90" aria-hidden />
        : <Info className="size-4 shrink-0 opacity-80" aria-hidden />}
        <span>{announcement.message}</span>
      </span>
    </div>
  );
}