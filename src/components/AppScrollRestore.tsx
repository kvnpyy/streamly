"use client";

import { bootAppScrollRestore, notifyAppPathname } from "@/lib/app-scroll-restore-boot";
import { syncEmbedTestSessionFlag } from "@/lib/stream-sources/embed-fallback";
import { usePathname } from "next/navigation";

export function AppScrollRestore() {
  const pathname = usePathname();
  if (pathname.startsWith("/app")) {
    notifyAppPathname(pathname);
  }

  return (
    <span
      ref={(node) => {
        if (!node) return;
        bootAppScrollRestore();
        syncEmbedTestSessionFlag(window.location.search);
      }}
      className="sr-only"
      aria-hidden
    />
  );
}
