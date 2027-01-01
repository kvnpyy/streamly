"use client";

import { AdminStreamSourceGrants } from "@/components/admin/AdminStreamSourceGrants";
import { AdminOwnSourcesModeToggle } from "@/components/admin/AdminOwnSourcesModeToggle";
import { streamSourceSaveWarnings } from "@/lib/stream-sources/save-warnings";
import type { AdminStreamSource } from "@/lib/stream-sources/types";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, Plus, Save, Trash2 } from "lucide-react";
import { useState } from "react";

function emptySource(order: number): AdminStreamSource {
  return {
    id: crypto.randomUUID(),
    name: "",
    enabled: true,
    baseUrl: "",
    protocol: "stremio_addon",
    sortOrder: order,
  };
}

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

export function AdminStreamSourcesPanel() {
  const queryClient = useQueryClient();
  const optionsQuery = useQuery({
    queryKey: ["admin-stream-sources-options"],
    queryFn: () =>
      adminFetch<{
        options: {
          iptvFallbackEnabled: boolean;
          braveEmbedProxyEnabled: boolean;
        };
      }>("/api/admin/stream-sources/options"),
  });
  const optionsMutation = useMutation({
    mutationFn: (patch: {
      iptvFallbackEnabled?: boolean;
      braveEmbedProxyEnabled?: boolean;
    }) =>
      adminFetch("/api/admin/stream-sources/options", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["admin-stream-sources-options"],
      });
    },
  });
  const listQuery = useQuery({
    queryKey: ["admin-stream-sources"],
    queryFn: () =>
      adminFetch<{ sources: AdminStreamSource[] }>("/api/admin/stream-sources"),
  });
  const [draft, setDraft] = useState<AdminStreamSource[] | null>(null);
  const rows = draft ?? listQuery.data?.sources ?? [];

  const saveMutation = useMutation({
    mutationFn: (sources: AdminStreamSource[]) =>
      adminFetch<{ sources: AdminStreamSource[] }>("/api/admin/stream-sources", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ sources }),
      }),
    onSuccess: (data) => {
      setDraft(data.sources);
      void queryClient.invalidateQueries({ queryKey: ["admin-stream-sources"] });
    },
  });

  function updateRow(id: string, patch: Partial<AdminStreamSource>) {
    setDraft((prev) => {
      const base = prev ?? listQuery.data?.sources ?? [];
      return base.map((r) => (r.id === id ? { ...r, ...patch } : r));
    });
  }

  function moveRow(id: string, delta: number) {
    setDraft((prev) => {
      const list = [...(prev ?? listQuery.data?.sources ?? [])];
      const idx = list.findIndex((r) => r.id === id);
      if (idx < 0) return list;
      const next = idx + delta;
      if (next < 0 || next >= list.length) return list;
      const tmp = list[idx]!;
      list[idx] = list[next]!;
      list[next] = tmp;
      return list.map((r, i) => ({ ...r, sortOrder: i }));
    });
  }

  function removeRow(id: string) {
    setDraft((prev) => {
      const base = prev ?? listQuery.data?.sources ?? [];
      return base
        .filter((r) => r.id !== id)
        .map((r, i) => ({ ...r, sortOrder: i }));
    });
  }

  function addRow() {
    setDraft((prev) => {
      const base = prev ?? listQuery.data?.sources ?? [];
      return [...base, emptySource(base.length)];
    });
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-(--text-dim) max-w-2xl">
        Private resolver URLs for your own licensed addons, or embed-player pages
        on your own network or domain. Nothing is preconfigured — only you manage
        sources here. Grant specific signed-in accounts below when you want them to
        resolve through a source. Enable Sources mode per account to swap Movies and
        TV Shows to catalog browsing while Live TV stays on IPTV. Embed player
        templates are expanded in the viewer&apos;s browser — the filled page URL is
        visible there, unlike proxied stream-type sources.
      </p>
      <AdminOwnSourcesModeToggle />
      <label className="flex items-center gap-2 text-sm max-w-2xl">
        <input
          type="checkbox"
          checked={optionsQuery.data?.options.iptvFallbackEnabled !== false}
          disabled={optionsMutation.isPending}
          onChange={(e) =>
            optionsMutation.mutate({ iptvFallbackEnabled: e.target.checked })
          }
        />
        Fall back to IPTV playlist when no granted source returns a stream
        (default on)
      </label>
      <label className="flex items-center gap-2 text-sm max-w-2xl">
        <input
          type="checkbox"
          checked={optionsQuery.data?.options.braveEmbedProxyEnabled !== false}
          disabled={optionsMutation.isPending}
          onChange={(e) =>
            optionsMutation.mutate({ braveEmbedProxyEnabled: e.target.checked })
          }
        />
        Same-site embed proxy (serve granted embeds through Streamly for
        cookie-gated players; default on)
      </label>
      {listQuery.isError ? (
        <p className="text-sm text-(--danger)" role="alert">
          {listQuery.error instanceof Error
            ? listQuery.error.message
            : "Failed to load sources"}
        </p>
      ) : null}
      {listQuery.isLoading ? (
        <p className="text-sm text-(--text-dim) inline-flex items-center gap-2">
          <Loader2 className="size-4 animate-spin" /> Loading sources…
        </p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row, index) => (
            <li key={row.id} className="card p-4 space-y-3">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <label className="inline-flex items-center gap-2 text-sm">
                  <input
                    type="checkbox"
                    checked={row.enabled}
                    onChange={(e) =>
                      updateRow(row.id, { enabled: e.target.checked })
                    }
                  />
                  Enabled
                </label>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => moveRow(row.id, -1)}
                    className="text-xs px-2 py-1 rounded border border-(--line) disabled:opacity-40"
                  >
                    Up
                  </button>
                  <button
                    type="button"
                    disabled={index === rows.length - 1}
                    onClick={() => moveRow(row.id, 1)}
                    className="text-xs px-2 py-1 rounded border border-(--line) disabled:opacity-40"
                  >
                    Down
                  </button>
                  <button
                    type="button"
                    onClick={() => removeRow(row.id)}
                    className="p-1.5 rounded-lg text-(--danger) hover:bg-(--danger)/10"
                    aria-label="Delete source"
                  >
                    <Trash2 className="size-4" />
                  </button>
                </div>
              </div>
              <input
                className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 text-sm"
                placeholder="Display name"
                value={row.name}
                onChange={(e) => updateRow(row.id, { name: e.target.value })}
              />
              <select
                className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 text-sm"
                value={row.protocol}
                onChange={(e) => {
                  const protocol =
                    e.target.value === "json_template"
                      ? "json_template"
                      : e.target.value === "embed_player"
                        ? "embed_player"
                        : "stremio_addon";
                  updateRow(row.id, { protocol });
                }}
              >
                <option value="stremio_addon">Stremio addon (/manifest.json)</option>
                <option value="json_template">Custom JSON URL template</option>
                <option value="embed_player">Embed player (iframe page URLs)</option>
              </select>
              {row.protocol === "embed_player" ? (
                <>
                  <input
                    className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 text-sm font-mono"
                    placeholder="http://media.local/embed/movie/{tmdbId}"
                    value={row.embedMovieUrlTemplate ?? ""}
                    onChange={(e) =>
                      updateRow(row.id, {
                        embedMovieUrlTemplate: e.target.value,
                      })
                    }
                  />
                  <input
                    className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 text-sm font-mono"
                    placeholder="http://media.local/embed/tv/{tmdbId}/{season}/{episode}"
                    value={row.embedTvUrlTemplate ?? ""}
                    onChange={(e) =>
                      updateRow(row.id, { embedTvUrlTemplate: e.target.value })
                    }
                  />
                  <p className="text-xs text-(--text-muted)">
                    Placeholders: {"{tmdbId}"} or {"{tmdb_id}"}, {"{imdbId}"} or {"{imdb_id}"}, {"{season}"}, {"{episode}"}. Optional {"{autoplay}"} and {"{muted}"} are filled from player preferences only when the template includes them.
                  </p>
                </>
              ) : (
                <>
                  <input
                    className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 text-sm font-mono"
                    placeholder="https://addon-host"
                    value={row.baseUrl}
                    onChange={(e) =>
                      updateRow(row.id, { baseUrl: e.target.value })
                    }
                  />
                  {row.protocol === "json_template" ? (
                    <input
                      className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 text-sm font-mono"
                      placeholder="{base}/stream/{type}/{id}.json"
                      value={row.streamUrlTemplate ?? ""}
                      onChange={(e) =>
                        updateRow(row.id, { streamUrlTemplate: e.target.value })
                      }
                    />
                  ) : null}
                </>
              )}
              {streamSourceSaveWarnings(row, {
                siteIsHttps:
                  typeof window === "undefined" ||
                  window.location.protocol === "https:",
              }).map((w) => (
                <p key={w} className="text-xs text-amber-400" role="status">
                  {w}
                </p>
              ))}
              {row.name &&
              (row.protocol === "embed_player"
                ? row.embedMovieUrlTemplate && row.embedTvUrlTemplate
                : row.baseUrl) ? (
                <AdminStreamSourceGrants sourceId={row.id} />
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-(--line) text-sm"
        >
          <Plus className="size-4" /> Add source
        </button>
        <button
          type="button"
          disabled={saveMutation.isPending || listQuery.isLoading}
          onClick={() => saveMutation.mutate(rows)}
          className={cn(
            "inline-flex items-center gap-2 px-4 py-2 rounded-lg btn-brand text-sm font-medium text-white",
            saveMutation.isPending && "opacity-60"
          )}
        >
          {saveMutation.isPending ? (
            <Loader2 className="size-4 animate-spin" />
          ) : (
            <Save className="size-4" />
          )}
          Save sources
        </button>
      </div>
      {saveMutation.isSuccess ? (
        <p className="text-sm text-(--text-dim)" role="status">
          Sources saved.
        </p>
      ) : null}
      {saveMutation.isError ? (
        <p className="text-sm text-(--danger)" role="alert">
          {saveMutation.error instanceof Error
            ? saveMutation.error.message
            : "Save failed"}
        </p>
      ) : null}
    </div>
  );
}