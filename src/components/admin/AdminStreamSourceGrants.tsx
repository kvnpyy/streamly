"use client";

import type { StreamSourceGrantView } from "@/lib/stream-sources/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, UserPlus, X } from "lucide-react";
import { useState } from "react";

type UserHit = { id: string; email: string; name: string | null };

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

export function AdminStreamSourceGrants({ sourceId }: { sourceId: string }) {
  const queryClient = useQueryClient();
  const grantsQuery = useQuery({
    queryKey: ["admin-stream-source-grants", sourceId],
    queryFn: () =>
      adminFetch<{ grants: StreamSourceGrantView[] }>(
        `/api/admin/stream-sources/grants?sourceId=${encodeURIComponent(sourceId)}`
      ),
  });
  const [email, setEmail] = useState("");
  const [searchQ, setSearchQ] = useState("");
  const searchQuery = useQuery({
    queryKey: ["admin-user-search", searchQ],
    queryFn: () =>
      adminFetch<{ users: UserHit[] }>(
        `/api/admin/users/search?q=${encodeURIComponent(searchQ)}`
      ),
    enabled: searchQ.trim().length >= 2,
  });

  const grantMutation = useMutation({
    mutationFn: (payload: { userId?: string; email?: string }) =>
      adminFetch<{ grants: StreamSourceGrantView[] }>(
        "/api/admin/stream-sources/grants",
        {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sourceId, ...payload }),
        }
      ),
    onSuccess: (data) => {
      queryClient.setQueryData(["admin-stream-source-grants", sourceId], {
        grants: data.grants,
      });
      setEmail("");
      setSearchQ("");
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (userId: string) =>
      adminFetch<{ grants: StreamSourceGrantView[] }>(
        "/api/admin/stream-sources/grants",
        {
          method: "DELETE",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ sourceId, userId }),
        }
      ),
    onSuccess: (data) => {
      queryClient.setQueryData(["admin-stream-source-grants", sourceId], {
        grants: data.grants,
      });
    },
  });

  const grants = grantsQuery.data?.grants ?? [];

  return (
    <div className="border-t border-(--line) pt-3 space-y-2">
      <p className="text-xs font-medium text-(--text-dim) uppercase tracking-wide">
        Shared with
      </p>
      {grantsQuery.isLoading ? (
        <p className="text-xs text-(--text-dim) inline-flex items-center gap-1">
          <Loader2 className="size-3 animate-spin" /> Loading access…
        </p>
      ) : grants.length ? (
        <ul className="space-y-1">
          {grants.map((g) => (
            <li
              key={g.userId}
              className="flex items-center justify-between gap-2 text-sm"
            >
              <span className="truncate">
                {g.email}
                {g.name ? (
                  <span className="text-(--text-muted)"> ({g.name})</span>
                ) : null}
              </span>
              <UserSourcesModeToggle userId={g.userId} />
              <button
                type="button"
                disabled={revokeMutation.isPending}
                onClick={() => revokeMutation.mutate(g.userId)}
                className="shrink-0 p-1 rounded text-(--text-dim) hover:text-(--danger) hover:bg-(--danger)/10"
                aria-label={`Revoke ${g.email}`}
              >
                <X className="size-4" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-xs text-(--text-muted)">No shared accounts yet.</p>
      )}
      <div className="flex flex-wrap gap-2">
        <input
          className="flex-1 min-w-[12rem] rounded-lg border border-(--line) bg-(--bg-2) px-3 py-1.5 text-sm"
          placeholder="Search users by email"
          value={email}
          onChange={(e) => {
            const v = e.target.value;
            setEmail(v);
            setSearchQ(v.trim());
          }}
        />
        <button
          type="button"
          disabled={grantMutation.isPending || !email.trim()}
          onClick={() =>
            grantMutation.mutate({
              email: email.trim(),
            })
          }
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-(--line) text-sm"
        >
          {grantMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <UserPlus className="size-4" />
          )}
          Grant
        </button>
      </div>
      {searchQuery.data?.users?.length ? (
        <ul className="rounded-lg border border-(--line) divide-y divide-(--line) max-h-32 overflow-y-auto">
          {searchQuery.data.users.map((u) => (
            <li key={u.id}>
              <button
                type="button"
                className="w-full text-left px-3 py-2 text-sm hover:bg-(--bg-3)"
                onClick={() => {
                  setEmail(u.email);
                  grantMutation.mutate({ userId: u.id });
                }}
              >
                {u.email}
                {u.name ? (
                  <span className="text-(--text-muted)"> · {u.name}</span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      {grantMutation.isError ? (
        <p className="text-xs text-(--danger)" role="alert">
          {grantMutation.error instanceof Error
            ? grantMutation.error.message
            : "Grant failed"}
        </p>
      ) : null}
    </div>
  );
}

function UserSourcesModeToggle({ userId }: { userId: string }) {
  const queryClient = useQueryClient();
  const modeQuery = useQuery({
    queryKey: ["admin-user-sources-mode", userId],
    queryFn: () =>
      adminFetch<{ sourcesMode: boolean }>(
        `/api/admin/stream-sources/user-mode?userId=${encodeURIComponent(userId)}`
      ),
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
    <label className="inline-flex items-center gap-1.5 text-xs shrink-0 cursor-pointer">
      <input
        type="checkbox"
        className="size-3.5 accent-(--brand)"
        checked={on}
        disabled={modeMutation.isPending || modeQuery.isLoading}
        onChange={(e) => modeMutation.mutate(e.target.checked)}
      />
      Sources mode
    </label>
  );
}