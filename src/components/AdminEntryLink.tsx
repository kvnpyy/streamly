"use client";

import { useStreamlyAdmin } from "@/hooks/use-streamly-admin";
import { cn } from "@/lib/utils";
import { Shield } from "lucide-react";
import Link from "next/link";

export function AdminEntryLink({ className }: { className?: string }) {
  const admin = useStreamlyAdmin().data === true;

  if (!admin) return null;

  return (
    <Link
      href="/app/admin"
      className={cn(
        "inline-flex items-center gap-2 text-sm text-(--text-dim) hover:text-(--text) transition-colors",
        className
      )}
    >
      <Shield className="size-4 text-(--brand)" aria-hidden />
      Admin
    </Link>
  );
}