"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, { ...init, cache: "no-store" });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(
      typeof err.error === "string" ? err.error : `Request failed (${res.status})`
    );
  }
  return res.json() as Promise<T>;
}

export function AdminOwnSourcesModeToggle() {
  const { data: session } = useSession();
  const userId = session?.user?.id ?? "";
  const queryClient = useQueryClient();
  const modeQuery = useQuery({
    queryKey: ["admin-user-sources-mode", userId],
    queryFn: () =>
      adminFetch<{ sourcesMode: boolean }>(
        `/api/admin/stream-sources/user-mode?userId=${encodeURIComponent(userId)}`
      ),
    enabled: Boolean(userId),
  });
  const modeMutation = useMutation({
    mutationFn: (enabled: boolean) =>
      adminFetch<{ sourcesMode: boolean }>("/api/admin/stream-sources/user-mode", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ userId, enabled }),
      }),
    onSuccess: (data) => {
      queryClient.setQueryData(["admin-user-sources-mode", userId], data);
      void queryClient.invalidateQueries({ queryKey: ["stream-sources-access"] });
    },
  });
  const on = modeQuery.data?.sourcesMode === true;
  return (
    <div className="card p-4 space-y-1 max-w-2xl">
      <label className="flex items-center gap-2 text-sm font-medium cursor-pointer">
        <input
          type="checkbox"
          className="size-4 accent-(--brand)"
          checked={on}
          disabled={!userId || modeQuery.isLoading || modeMutation.isPending}
          onChange={(e) => modeMutation.mutate(e.target.checked)}
        />
        Use Sources mode on my account
      </label>
      <p className="text-xs text-(--text-dim)">
        When on, your Movies and TV Shows come from the catalog and play through
        your sources. Live TV stays on IPTV. No sharing grants are needed for
        your own admin account.
      </p>
      {modeMutation.isError ? (
        <p className="text-xs text-(--danger)" role="alert">
          {modeMutation.error instanceof Error
            ? modeMutation.error.message
            : "Could not update Sources mode"}
        </p>
      ) : null}
    </div>
  );
}
