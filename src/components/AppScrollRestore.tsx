"use client";

import { bootAppScrollRestore, notifyAppPathname } from "@/lib/app-scroll-restore-boot";
import { usePathname } from "next/navigation";

export function AppScrollRestore() {
  const pathname = usePathname();
  if (pathname.startsWith("/app")) {
    notifyAppPathname(pathname);
  }

  return (
    <span
      ref={(node) => {
        if (node) bootAppScrollRestore();
      }}
      className="sr-only"
      aria-hidden
    />
  );
}