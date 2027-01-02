"use client";

import {
  fillProviderUrlTemplate,
  validateProviderUrlTemplate,
} from "@/lib/video-providers/template";
import type { VideoProviderKind } from "@/lib/video-providers/types";
import { cn } from "@/lib/utils";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { useMemo, useState } from "react";

type ProviderApiRow = {
  id: string;
  providerName: string;
  kind: VideoProviderKind;
  baseUrlTemplate: string;
  tvUrlTemplate: string;
  priorityWeight: number;
  isActive: boolean;
  healthCheckMediaId: string;
  lastStatus: "up" | "down" | "degraded" | null;
  lastLatencyMs: number | null;
  lastCheckedAt: string | null;
  uptimePercentage: number;
  consecutiveFailures: number;
  embedSandbox: boolean;
};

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

function statusDot(status: ProviderApiRow["lastStatus"], active: boolean) {
  if (!active) {
    return "bg-(--text-muted)";
  }
  if (status === "up") return "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.6)]";
  if (status === "degraded") return "bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.5)]";
  if (status === "down") return "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.55)]";
  return "bg-(--text-muted)";
}

function emptyProvider(order: number): ProviderApiRow {
  return {
    id: crypto.randomUUID(),
    providerName: "",
    kind: "hls",
    baseUrlTemplate: "",
    tvUrlTemplate: "",
    priorityWeight: 100 - order,
    isActive: true,
    healthCheckMediaId: "550",
    lastStatus: null,
    lastLatencyMs: null,
    lastCheckedAt: null,
    uptimePercentage: 100,
    consecutiveFailures: 0,
    embedSandbox: true,
  };
}

const SAMPLE_CTX = {
  mediaId: "550",
  tmdbId: "550",
  imdbId: "tt0137523",
  season: 1,
  episode: 1,
};

export function AdminVideoProvidersPanel() {
  const queryClient = useQueryClient();
  const optionsQuery = useQuery({
    queryKey: ["admin-video-providers-options"],
    queryFn: () =>
      adminFetch<{
        options: { healthCheckIntervalMinutes: number; httpAllowlistHosts: string[] };
      }>("/api/admin/video-providers/options"),
  });

  const listQuery = useQuery({
    queryKey: ["admin-video-providers"],
    queryFn: () =>
      adminFetch<{ providers: ProviderApiRow[] }>("/api/admin/video-providers"),
  });

  const [draft, setDraft] = useState<ProviderApiRow[] | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const rows = draft ?? listQuery.data?.providers ?? [];

  const saveMutation = useMutation({
    mutationFn: (providers: ProviderApiRow[]) =>
      adminFetch("/api/admin/video-providers", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ providers }),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-video-providers"] });
    },
  });

  const healthMutation = useMutation({
    mutationFn: (providerId?: string) =>
      adminFetch("/api/admin/video-providers/health", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(providerId ? { providerId } : {}),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["admin-video-providers"] });
    },
  });

  const optionsMutation = useMutation({
    mutationFn: (patch: { healthCheckIntervalMinutes?: number }) =>
      adminFetch("/api/admin/video-providers/options", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(patch),
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: ["admin-video-providers-options"],
      });
    },
  });

  const editing = useMemo(
    () => rows.find((r) => r.id === editingId) ?? rows[0] ?? null,
    [rows, editingId]
  );

  const moviePreview = editing
    ? fillProviderUrlTemplate(editing.baseUrlTemplate, SAMPLE_CTX)
    : null;
  const tvPreview = editing
    ? fillProviderUrlTemplate(editing.tvUrlTemplate, SAMPLE_CTX)
    : null;

  const movieValidation = editing
    ? validateProviderUrlTemplate(editing.baseUrlTemplate, {
        httpAllowlistHosts: optionsQuery.data?.options.httpAllowlistHosts,
      })
    : null;
  const tvValidation = editing
    ? validateProviderUrlTemplate(editing.tvUrlTemplate, {
        httpAllowlistHosts: optionsQuery.data?.options.httpAllowlistHosts,
      })
    : null;

  function updateRow(id: string, patch: Partial<ProviderApiRow>) {
    setDraft((prev) => {
      const base = prev ?? listQuery.data?.providers ?? [];
      return base.map((r) => (r.id === id ? { ...r, ...patch } : r));
    });
  }

  function moveRow(id: string, delta: number) {
    setDraft((prev) => {
      const list = [...(prev ?? listQuery.data?.providers ?? [])];
      const idx = list.findIndex((r) => r.id === id);
      if (idx < 0) return list;
      const next = idx + delta;
      if (next < 0 || next >= list.length) return list;
      const tmp = list[idx]!;
      list[idx] = list[next]!;
      list[next] = tmp;
      return list.map((r, i) => ({
        ...r,
        priorityWeight: 1000 - i * 10,
      }));
    });
  }

  function removeRow(id: string) {
    setDraft((prev) => {
      const base = (prev ?? listQuery.data?.providers ?? []).filter(
        (r) => r.id !== id
      );
      return base.map((r, i) => ({ ...r, priorityWeight: 1000 - i * 10 }));
    });
    if (editingId === id) setEditingId(null);
  }

  function addRow() {
    setDraft((prev) => {
      const base = prev ?? listQuery.data?.providers ?? [];
      const row = emptyProvider(base.length);
      setEditingId(row.id);
      return [...base, row];
    });
  }

  return (
    <div className="space-y-8">
      <div className="space-y-3">
        <MotionHeader
          title="Provider health dashboard"
          subtitle="Direct HLS and embed URL templates ranked by health, weight, and latency. One example self-hosted HLS provider ships by default; add your own in the editor."
        />
        <MotionStats
          intervalMin={optionsQuery.data?.options.healthCheckIntervalMinutes ?? 5}
          onIntervalChange={(n) => optionsMutation.mutate({ healthCheckIntervalMinutes: n })}
          checking={healthMutation.isPending}
          onCheckAll={() => healthMutation.mutate(undefined)}
        />
        <MotionTable
          rows={rows}
          loading={listQuery.isLoading}
          onEdit={setEditingId}
          editingId={editingId}
          onToggle={(id, active) => updateRow(id, { isActive: active })}
          onMove={moveRow}
          onCheckOne={(id) => healthMutation.mutate(id)}
          checkPending={healthMutation.isPending}
        />
      </div>

      <MotionEditor
        editing={editing}
        moviePreview={moviePreview}
        tvPreview={tvPreview}
        movieValidation={movieValidation}
        tvValidation={tvValidation}
        onChange={(patch) => editing && updateRow(editing.id, patch)}
        onTest={() => editing && healthMutation.mutate(editing.id)}
        testPending={healthMutation.isPending}
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={addRow}
          className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-(--line) text-sm"
        >
          <Plus className="size-4" /> Add provider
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
          Save providers
        </button>
        {editing ? (
          <button
            type="button"
            onClick={() => removeRow(editing.id)}
            className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-(--danger)/40 text-(--danger) text-sm"
          >
            <Trash2 className="size-4" /> Remove selected
          </button>
        ) : null}
      </div>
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

function MotionHeader({
  title,
  subtitle,
}: {
  title: string;
  subtitle: string;
}) {
  return (
    <div className="space-y-1">
      <h3 className="text-base font-semibold flex items-center gap-2">
        <Activity className="size-4 text-(--brand)" /> {title}
      </h3>
      <p className="text-sm text-(--text-dim) max-w-3xl">{subtitle}</p>
    </div>
  );
}

function MotionStats({
  intervalMin,
  onIntervalChange,
  checking,
  onCheckAll,
}: {
  intervalMin: number;
  onIntervalChange: (n: number) => void;
  checking: boolean;
  onCheckAll: () => void;
}) {
  return (
    <div className="flex flex-wrap items-end gap-4 card p-4">
      <label className="text-sm space-y-1">
        <span className="text-(--text-dim) block">Health check interval (minutes)</span>
        <input
          type="number"
          min={1}
          max={1440}
          className="w-28 rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 text-sm"
          value={intervalMin}
          onChange={(e) => onIntervalChange(Number(e.target.value) || 5)}
        />
      </label>
      <button
        type="button"
        disabled={checking}
        onClick={onCheckAll}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg border border-(--line) text-sm font-medium"
      >
        {checking ? (
          <Loader2 className="size-4 animate-spin" />
        ) : (
          <RefreshCw className="size-4" />
        )}
        Check now
      </button>
    </div>
  );
}

function MotionTable({
  rows,
  loading,
  onEdit,
  editingId,
  onToggle,
  onMove,
  onCheckOne,
  checkPending,
}: {
  rows: ProviderApiRow[];
  loading: boolean;
  onEdit: (id: string) => void;
  editingId: string | null;
  onToggle: (id: string, active: boolean) => void;
  onMove: (id: string, delta: number) => void;
  onCheckOne: (id: string) => void;
  checkPending: boolean;
}) {
  if (loading) {
    return (
      <p className="text-sm text-(--text-dim) inline-flex items-center gap-2">
        <Loader2 className="size-4 animate-spin" /> Loading providers…
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <div className="md:hidden space-y-3">
        {rows.map((row, index) => (
          <div
            key={row.id}
            className={cn(
              "rounded-xl border border-(--line) p-4 space-y-3 bg-(--bg-2)/40",
              editingId === row.id && "ring-1 ring-(--brand)/40"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <button
                type="button"
                className="text-left font-medium"
                onClick={() => onEdit(row.id)}
              >
                <span
                  className={cn(
                    "inline-block size-2.5 rounded-full mr-2 align-middle",
                    statusDot(row.lastStatus, row.isActive)
                  )}
                />
                {row.providerName || "Untitled"}
              </button>
              <input
                type="checkbox"
                checked={row.isActive}
                onChange={(e) => onToggle(row.id, e.target.checked)}
                aria-label={`Active ${row.providerName}`}
              />
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs text-(--text-muted)">
              <dt>Kind</dt>
              <dd className="uppercase">{row.kind}</dd>
              <dt>Latency</dt>
              <dd>{row.lastLatencyMs != null ? `${row.lastLatencyMs} ms` : "—"}</dd>
              <dt>Uptime</dt>
              <dd>{row.uptimePercentage}%</dd>
            </dl>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs text-(--text-dim)">Priority</span>
              <button
                type="button"
                disabled={index === 0}
                onClick={() => onMove(row.id, -1)}
                className="p-1.5 rounded border border-(--line) disabled:opacity-30"
                aria-label="Raise priority"
              >
                <ArrowUp className="size-3.5" />
              </button>
              <button
                type="button"
                disabled={index === rows.length - 1}
                onClick={() => onMove(row.id, 1)}
                className="p-1.5 rounded border border-(--line) disabled:opacity-30"
                aria-label="Lower priority"
              >
                <ArrowDown className="size-3.5" />
              </button>
              <button
                type="button"
                disabled={checkPending}
                onClick={() => onCheckOne(row.id)}
                className="ml-auto text-xs px-2 py-1 rounded border border-(--line)"
              >
                Test
              </button>
            </div>
          </div>
        ))}
      </div>
      <div className="hidden md:block overflow-x-auto rounded-xl border border-(--line)">
      <table className="min-w-full text-sm">
        <thead className="bg-(--bg-2) text-(--text-dim) text-left">
          <tr>
            <th className="px-3 py-2 font-medium">Status</th>
            <th className="px-3 py-2 font-medium">Provider</th>
            <th className="px-3 py-2 font-medium hidden sm:table-cell">Kind</th>
            <th className="px-3 py-2 font-medium">Latency</th>
            <th className="px-3 py-2 font-medium hidden md:table-cell">Uptime</th>
            <th className="px-3 py-2 font-medium hidden lg:table-cell">Checked</th>
            <th className="px-3 py-2 font-medium">Active</th>
            <th className="px-3 py-2 font-medium">Priority</th>
            <th className="px-3 py-2 font-medium" />
          </tr>
        </thead>
        <tbody>
          {rows.map((row, index) => (
            <tr
              key={row.id}
              className={cn(
                "border-t border-(--line) hover:bg-(--bg-2)/60",
                editingId === row.id && "bg-(--brand)/5"
              )}
            >
              <td className="px-3 py-2">
                <span
                  className={cn(
                    "inline-block size-2.5 rounded-full",
                    statusDot(row.lastStatus, row.isActive)
                  )}
                  title={row.lastStatus ?? "unknown"}
                />
              </td>
              <td className="px-3 py-2">
                <button
                  type="button"
                  className="text-left font-medium hover:underline"
                  onClick={() => onEdit(row.id)}
                >
                  {row.providerName || "Untitled"}
                </button>
              </td>
              <td className="px-3 py-2 hidden sm:table-cell uppercase text-xs text-(--text-muted)">
                {row.kind}
              </td>
              <td className="px-3 py-2 tabular-nums">
                {row.lastLatencyMs != null ? `${row.lastLatencyMs} ms` : "—"}
              </td>
              <td className="px-3 py-2 tabular-nums hidden md:table-cell">
                {row.uptimePercentage}%
              </td>
              <td className="px-3 py-2 text-(--text-muted) hidden lg:table-cell">
                {row.lastCheckedAt
                  ? new Date(row.lastCheckedAt).toLocaleString()
                  : "—"}
              </td>
              <td className="px-3 py-2">
                <input
                  type="checkbox"
                  checked={row.isActive}
                  onChange={(e) => onToggle(row.id, e.target.checked)}
                  aria-label={`Toggle ${row.providerName}`}
                />
              </td>
              <td className="px-3 py-2">
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={index === 0}
                    onClick={() => onMove(row.id, -1)}
                    className="p-1 rounded border border-(--line) disabled:opacity-30"
                    aria-label="Raise priority"
                  >
                    <ArrowUp className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={index === rows.length - 1}
                    onClick={() => onMove(row.id, 1)}
                    className="p-1 rounded border border-(--line) disabled:opacity-30"
                    aria-label="Lower priority"
                  >
                    <ArrowDown className="size-3.5" />
                  </button>
                </div>
              </td>
              <td className="px-3 py-2">
                <button
                  type="button"
                  disabled={checkPending}
                  onClick={() => onCheckOne(row.id)}
                  className="text-xs px-2 py-1 rounded border border-(--line)"
                >
                  Test
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      </div>
    </div>
  );
}

function MotionEditor({
  editing,
  moviePreview,
  tvPreview,
  movieValidation,
  tvValidation,
  onChange,
  onTest,
  testPending,
}: {
  editing: ProviderApiRow | null;
  moviePreview: string | null;
  tvPreview: string | null;
  movieValidation: ReturnType<typeof validateProviderUrlTemplate> | null;
  tvValidation: ReturnType<typeof validateProviderUrlTemplate> | null;
  onChange: (patch: Partial<ProviderApiRow>) => void;
  onTest: () => void;
  testPending: boolean;
}) {
  if (!editing) {
    return (
      <p className="text-sm text-(--text-dim)">
        Select a provider from the dashboard to edit URL templates.
      </p>
    );
  }
  return (
    <div className="card p-4 md:p-6 space-y-4">
      <h3 className="text-base font-semibold">URL template editor</h3>
      <div className="grid gap-4 md:grid-cols-2">
        <label className="text-sm space-y-1 md:col-span-2">
          <span className="text-(--text-dim)">Display name</span>
          <input
            className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2"
            value={editing.providerName}
            onChange={(e) => onChange({ providerName: e.target.value })}
          />
        </label>
        <label className="text-sm space-y-1">
          <span className="text-(--text-dim)">Kind</span>
          <select
            className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2"
            value={editing.kind}
            onChange={(e) =>
              onChange({ kind: e.target.value === "embed" ? "embed" : "hls" })
            }
          >
            <option value="hls">HLS (native / hls.js)</option>
            <option value="embed">Embed (iframe)</option>
          </select>
        </label>
        <label className="text-sm space-y-1">
          <span className="text-(--text-dim)">Health check media id</span>
          <input
            className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 font-mono"
            value={editing.healthCheckMediaId}
            onChange={(e) => onChange({ healthCheckMediaId: e.target.value })}
          />
        </label>
        {editing.kind === "embed" ? (
          <div className="text-sm space-y-2 md:col-span-2">
            <label className="inline-flex items-center gap-2">
              <input
                type="checkbox"
                checked={editing.embedSandbox}
                onChange={(e) => onChange({ embedSandbox: e.target.checked })}
              />
              Sandbox iframe
            </label>
            {!editing.embedSandbox ? (
              <p className="text-xs text-amber-400/90" role="status">
                Without sandbox, this provider&apos;s page can open pop-ups or
                redirect the Streamly tab.
              </p>
            ) : null}
          </div>
        ) : null}
        <label className="text-sm space-y-1 md:col-span-2">
          <span className="text-(--text-dim)">Movie URL template</span>
          <input
            className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 font-mono text-xs sm:text-sm"
            value={editing.baseUrlTemplate}
            onChange={(e) => onChange({ baseUrlTemplate: e.target.value })}
          />
          {movieValidation && !movieValidation.ok ? (
            <p className="text-xs text-(--danger)">{movieValidation.error}</p>
          ) : null}
          {moviePreview ? (
            <p className="text-xs text-(--text-muted) break-all">
              Preview: {moviePreview}
            </p>
          ) : null}
        </label>
        <label className="text-sm space-y-1 md:col-span-2">
          <span className="text-(--text-dim)">TV URL template</span>
          <input
            className="w-full rounded-lg border border-(--line) bg-(--bg-2) px-3 py-2 font-mono text-xs sm:text-sm"
            value={editing.tvUrlTemplate}
            onChange={(e) => onChange({ tvUrlTemplate: e.target.value })}
          />
          {tvValidation && !tvValidation.ok ? (
            <p className="text-xs text-(--danger)">{tvValidation.error}</p>
          ) : null}
          {tvPreview ? (
            <p className="text-xs text-(--text-muted) break-all">
              Preview: {tvPreview}
            </p>
          ) : null}
        </label>
      </div>
      <p className="text-xs text-(--text-muted)">
        Variables: {"{media_id}"}, {"{imdb_id}"}, {"{tmdb_id}"}, {"{season}"}, {"{episode}"}. Values are URL-encoded; only https (or http for private / allowlisted hosts).
      </p>
      <button
        type="button"
        disabled={testPending}
        onClick={onTest}
        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-(--line) text-sm"
      >
        {testPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
        Test health check
      </button>
    </div>
  );
}