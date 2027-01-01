"use client";

import { cn } from "@/lib/utils";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";

export function TvHomeQuickNav({
  items,
  className,
  onGridKeyDown,
}: {
  items: Array<{
    href: string;
    label: string;
    icon: LucideIcon;
    accent?: string;
  }>;
  className?: string;
  onGridKeyDown?: (
    target: HTMLElement,
    event: React.KeyboardEvent<HTMLElement>
  ) => void;
}) {
  return (
    <nav
      className={cn("tv-home-quick-nav", className)}
      aria-label="Quick destinations"
      onKeyDown={
        onGridKeyDown
          ? (e) => onGridKeyDown(e.currentTarget, e)
          : undefined
      }
    >
      {items.map(({ href, label, icon: Icon, accent }) => (
        <Link
          key={href}
          href={href}
          data-tv-card-root
          className={cn("tv-home-quick-nav__pill focus-ring", accent)}
        >
          <Icon className="size-5 shrink-0" aria-hidden />
          <span>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
