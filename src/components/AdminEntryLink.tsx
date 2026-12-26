"use client";

import { cn } from "@/lib/utils";
import { Shield } from "lucide-react";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { useEffect, useState } from "react";

export function AdminEntryLink({ className }: { className?: string }) {
  const { status } = useSession();
  const [admin, setAdmin] = useState(false);

  useEffect(() => {
    if (status !== "authenticated") {
      setAdmin(false);
      return;
    }
    let cancelled = false;
    void fetch("/api/admin/me", { cache: "no-store" })
      .then((r) => {
        if (!cancelled) setAdmin(r.ok);
      })
      .catch(() => {
        if (!cancelled) setAdmin(false);
      });
    return () => {
      cancelled = true;
    };
  }, [status]);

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