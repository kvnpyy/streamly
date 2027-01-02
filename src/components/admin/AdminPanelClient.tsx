"use client";

import { ExpiredCtaPreview } from "@/components/admin/ExpiredCtaPreview";
import { SectionHeader } from "@/components/SectionHeader";
import { refreshSitePublicConfig } from "@/lib/site-public-config-context";
import { buildAdminExpiredCtaPutBody } from "@/lib/admin-expired-cta-put-body";
import {
  EXPIRED_CTA_DEFAULT_BUTTON_LABEL,
  EXPIRED_CTA_DEFAULT_HEADLINE,
} from "@/lib/expired-cta-admin-defaults";
import type { SiteExpiredCtaDbConfig } from "@/lib/site-settings";
import { cn } from "@/lib/utils";
import { AdminStreamSourcesPanel } from "@/components/admin/AdminStreamSourcesPanel";
import { AdminVideoProvidersPanel } from "@/components/admin/AdminVideoProvidersPanel";
import {
  Activity,
  Loader2,
  Megaphone,
  Plug,
  RefreshCw,
  Scissors,
  Server,
  Sparkles,
  Users,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";

type Tab = "overview" | "transcodes" | "sources" | "announcement" | "cta";

type StatsPayload = {
  users: {
    total: number;
    activeLast24h: number;
    activeLast7d: number;
    watchStateActive24h: number;
    recentSignups: Array<{
      email: string;
      createdAt: string;
      emailVerified: boolean;
      providerAccounts: number;
    }>;
  };
  transcodes: {
    vod: {
      enabled: boolean;
      maxJobs: number;
      activeFfmpeg: number;
      spawnGateSlotsInUse: number;
      queuedOrStarting: number;
      jobs: Array<{
        key: string;
        state: string;
        ffmpegRunning: boolean;
        ffmpegPid: number | null;
        ageMs: number;
        viewerActive: boolean;
        upstreamHint: string;
      }>;
    };
    liveRemux: {
      enabled: boolean;
      maxJobs: number;
      activeJobs: number;
      jobs: Array<{
        hash: string;
        mode: string;
        ffmpegRunning: boolean;
        idleMs: number;
      }>;
    };
  };
  server: {
    runtime: { uptimeSec: number; node: { rssMb: number; heapUsedMb: number } };
    loadAvg: { m1: number; m5: number; m15: number };
    systemMemory: { totalMb: number; freeMb: number };
    database: { ok: boolean; sizeBytes: number | null };
    disk: { cacheDirBytes: number | null; dataDirBytes: number | null };
  };
};

function mb(n: number | null | undefined): string {
  if (n == null || !Number.isFinite(n)) return "—";
  if (n > 1_000_000_000) return `${(n / 1_000_000_000).toFixed(2)} GB`;
  return `${Math.round(n / 1_000_000)} MB`;
}

function fmtUptime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m`;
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

export function AdminPanelClient() {
  const [tab, setTab] = useState<Tab>("overview");
  const [stats, setStats] = useState<StatsPayload | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [announcement, setAnnouncement] = useState({
    enabled: false,
    message: "",
    severity: "info" as "info" | "warning",
  });
  const [cta, setCta] = useState<SiteExpiredCtaDbConfig>({
    enabled: false,
    ctaHeadline: "",
    ctaSubtext: "",
    buttonLabel: "",
    url: "",
    buttonBadge: "",
  });
  const [ctaPreview, setCtaPreview] = useState<
    Parameters<typeof ExpiredCtaPreview>[0]["preview"]
  >(null);
  const [saveMsg, setSaveMsg] = useState<string | null>(null);
  const [ctaSaveError, setCtaSaveError] = useState<string | null>(null);
  const [ctaSaveOk, setCtaSaveOk] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setStatsError(null);
    try {
      const data = await adminFetch<StatsPayload & { ok: boolean }>("/api/admin/stats");
      setStats(data);
    } catch (e) {
      setStatsError(e instanceof Error ? e.message : "Failed to load stats");
    }
  }, []);

  const loadSettings = useCallback(async () => {
    const [ann, ctaRes] = await Promise.all([
      adminFetch<{ announcement: typeof announcement }>("/api/admin/announcement"),
      adminFetch<{ config: SiteExpiredCtaDbConfig; preview: typeof ctaPreview }>(
        "/api/admin/expired-cta"
      ),
    ]);
    setAnnouncement(ann.announcement);
    setCta(ctaRes.config);
    setCtaPreview(ctaRes.preview);
  }, []);

  const reloadAll = useCallback(async () => {
    setBusy(true);
    try {
      await Promise.all([loadStats(), loadSettings()]);
    } finally {
      setBusy(false);
    }
  }, [loadStats, loadSettings]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void reloadAll();
    }, 0);
    return () => window.clearTimeout(t);
  }, [reloadAll]);

  async function saveAnnouncement() {
    setSaveMsg(null);
    setBusy(true);
    try {
      await adminFetch("/api/admin/announcement", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(announcement),
      });
      refreshSitePublicConfig();
      setSaveMsg("Announcement saved.");
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function saveCta() {
    setCtaSaveError(null);
    setCtaSaveOk(null);
    setBusy(true);
    try {
      const res = await adminFetch<{
        preview: typeof ctaPreview;
        config: SiteExpiredCtaDbConfig;
      }>("/api/admin/expired-cta", {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: buildAdminExpiredCtaPutBody(cta),
      });
      setCta(res.config);
      setCtaPreview(res.preview);
      refreshSitePublicConfig();
      setCtaSaveOk("Expired-subscription CTA saved.");
    } catch (e) {
      setCtaSaveError(e instanceof Error ? e.message : "Save failed");
    } finally {
      setBusy(false);
    }
  }

  async function reapTranscodes() {
    setBusy(true);
    setSaveMsg(null);
    try {
      await adminFetch("/api/admin/transcodes/reap", { method: "POST" });
      await loadStats();
      setSaveMsg("Idle / orphan transcode sweep finished.");
    } catch (e) {
      setSaveMsg(e instanceof Error ? e.message : "Sweep failed");
    } finally {
      setBusy(false);
    }
  }

  async function stopJob(key: string) {
    setBusy(true);
    try {
      await adminFetch(
        `/api/admin/transcodes/${encodeURIComponent(key)}/stop`,
        { method: "POST" }
      );
      await loadStats();
    } finally {
      setBusy(false);
    }
  }

  const tabs: { id: Tab; label: string; icon: typeof Users }[] = [
    { id: "overview", label: "Overview", icon: Activity },
    { id: "transcodes", label: "Transcodes", icon: Server },
    { id: "sources", label: "Sources", icon: Plug },
    { id: "announcement", label: "Banner", icon: Megaphone },
    { id: "cta", label: "Expired CTA", icon: Sparkles },
  ];

  return (
    <div className="space-y-6 max-w-5xl pb-10">
      <SectionHeader
        eyebrow="Owner"
        title="Admin"
        description="Live health, transcode controls, and site-wide messaging."
        right={
          <div className="flex items-center gap-2">
            <Link
              href="/app/settings"
              className="text-sm text-(--text-dim) hover:text-(--text)"
            >
              ← Settings
            </Link>
            <button
              type="button"
              disabled={busy}
              onClick={() => void reloadAll()}
              className="inline-flex items-center gap-1.5 text-sm px-3 py-1.5 rounded-lg border border-(--line) hover:border-(--line-2) disabled:opacity-50"
            >
              {busy ?
                <Loader2 className="size-4 animate-spin" />
              : <RefreshCw className="size-4" />}
              Refresh
            </button>
          </div>
        }
      />

      <nav className="flex flex-wrap gap-2 border-b border-(--line) pb-2">
        {tabs.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={cn(
              "inline-flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium transition-colors",
              tab === id ?
                "bg-(--brand)/20 text-(--text)"
              : "text-(--text-dim) hover:text-(--text) hover:bg-(--bg-3)"
            )}
          >
            <Icon className="size-4" aria-hidden />
            {label}
          </button>
        ))}
      </nav>

      {saveMsg ? (
        <p className="text-sm text-(--text-dim)" role="status">
          {saveMsg}
        </p>
      ) : null}
      {statsError ? (
        <p className="text-sm text-(--danger)" role="alert">
          {statsError}
        </p>
      ) : null}

      {tab === "overview" && stats ?
        <div className="space-y-6">
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="Total users" value={String(stats.users.total)} icon={Users} />
            <StatCard
              label="Active (24h)"
              value={String(stats.users.activeLast24h)}
              hint="Streamly sign-in"
            />
            <StatCard
              label="Active (7d)"
              value={String(stats.users.activeLast7d)}
            />
            <StatCard
              label="Sync activity (24h)"
              value={String(stats.users.watchStateActive24h)}
              hint="Watch state writes"
            />
          </div>
          <section className="card p-5 space-y-3">
            <h3 className="font-semibold flex items-center gap-2">
              <Server className="size-4 text-(--brand)" />
              Server snapshot
            </h3>
            <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-sm">
              <Row label="Uptime" value={fmtUptime(stats.server.runtime.uptimeSec)} />
              <Row
                label="Node RSS / heap"
                value={`${stats.server.runtime.node.rssMb} MB / ${stats.server.runtime.node.heapUsedMb} MB`}
              />
              <Row
                label="Load avg"
                value={`${stats.server.loadAvg.m1.toFixed(2)} / ${stats.server.loadAvg.m5.toFixed(2)} / ${stats.server.loadAvg.m15.toFixed(2)}`}
              />
              <Row
                label="System RAM free"
                value={`${stats.server.systemMemory.freeMb} / ${stats.server.systemMemory.totalMb} MB`}
              />
              <Row
                label="SQLite"
                value={
                  stats.server.database.ok ?
                    `OK · ${mb(stats.server.database.sizeBytes)}`
                  : "Unhealthy"
                }
              />
              <Row label="Data dir" value={mb(stats.server.disk.dataDirBytes)} />
              <Row label="Transcode cache" value={mb(stats.server.disk.cacheDirBytes)} />
            </dl>
          </section>
          <section className="card p-5">
            <h3 className="font-semibold mb-3">Recent sign-ups</h3>
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="text-(--text-muted) border-b border-(--line)">
                  <tr>
                    <th className="py-2 pr-4 font-medium">Email</th>
                    <th className="py-2 pr-4 font-medium">Joined</th>
                    <th className="py-2 pr-4 font-medium">Verified</th>
                    <th className="py-2 font-medium">Providers</th>
                  </tr>
                </thead>
                <tbody>
                  {stats.users.recentSignups.map((u) => (
                    <tr key={u.email} className="border-b border-(--line)/60">
                      <td className="py-2 pr-4 font-mono text-xs">{u.email}</td>
                      <td className="py-2 pr-4 text-(--text-dim)">
                        {new Date(u.createdAt).toLocaleString()}
                      </td>
                      <td className="py-2 pr-4">{u.emailVerified ? "Yes" : "No"}</td>
                      <td className="py-2">{u.providerAccounts}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      : null}

      {tab === "transcodes" && stats ?
        <div className="space-y-6">
          <section className="card p-5">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
              <div>
                <h3 className="font-semibold">VOD transcodes</h3>
                <p className="text-sm text-(--text-dim) mt-1">
                  {stats.transcodes.vod.enabled ? "Enabled" : "Disabled"} · slots{" "}
                  {stats.transcodes.vod.spawnGateSlotsInUse}/
                  {stats.transcodes.vod.maxJobs} · ffmpeg running{" "}
                  {stats.transcodes.vod.activeFfmpeg}
                </p>
              </div>
              <button
                type="button"
                disabled={busy}
                onClick={() => void reapTranscodes()}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg btn-brand text-sm font-medium disabled:opacity-50"
              >
                <Scissors className="size-4" />
                Reap idle / orphans
              </button>
            </div>
            <JobTable
              jobs={stats.transcodes.vod.jobs}
              onStop={(key) => void stopJob(key)}
              busy={busy}
            />
          </section>
          <section className="card p-5">
            <h3 className="font-semibold mb-2">Live remux</h3>
            <p className="text-sm text-(--text-dim) mb-3">
              {stats.transcodes.liveRemux.enabled ? "Enabled" : "Disabled"} · active{" "}
              {stats.transcodes.liveRemux.activeJobs}/{stats.transcodes.liveRemux.maxJobs}
            </p>
            {stats.transcodes.liveRemux.jobs.length === 0 ?
              <p className="text-sm text-(--text-dim)">No live remux jobs in memory.</p>
            : <ul className="text-sm space-y-2 font-mono text-xs">
                {stats.transcodes.liveRemux.jobs.map((j) => (
                  <li key={j.hash} className="border border-(--line) rounded-lg px-3 py-2">
                    {j.hash.slice(0, 12)} · {j.mode} ·{" "}
                    {j.ffmpegRunning ? "running" : "idle"} · idle{" "}
                    {Math.round(j.idleMs / 1000)}s
                  </li>
                ))}
              </ul>
            }
          </section>
        </div>
      : null}

      {tab === "announcement" ?
        <section className="card p-5 space-y-4 max-w-2xl">
          <Toggle
            label="Show site-wide banner"
            value={announcement.enabled}
            onChange={(v) => setAnnouncement((a) => ({ ...a, enabled: v }))}
          />
          <label className="block text-sm">
            <span className="text-(--text-dim)">Severity</span>
            <select
              value={announcement.severity}
              onChange={(e) =>
                setAnnouncement((a) => ({
                  ...a,
                  severity: e.target.value === "warning" ? "warning" : "info",
                }))
              }
              className="mt-1 w-full h-10 rounded-lg bg-(--bg-3) border border-(--line) px-3"
            >
              <option value="info">Info</option>
              <option value="warning">Warning</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-(--text-dim)">Message</span>
            <textarea
              value={announcement.message}
              onChange={(e) =>
                setAnnouncement((a) => ({ ...a, message: e.target.value }))
              }
              rows={3}
              className="mt-1 w-full rounded-lg bg-(--bg-3) border border-(--line) px-3 py-2"
              placeholder="Maintenance tonight 10pm UTC…"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => void saveAnnouncement()}
            className="px-4 py-2 rounded-lg btn-brand text-sm font-medium disabled:opacity-50"
          >
            Save banner
          </button>
        </section>
      : null}

      {tab === "sources" ?
        <div className="space-y-8">
          <section className="card p-5 space-y-4">
            <h2 className="text-lg font-semibold">Stream sources</h2>
            <AdminStreamSourcesPanel />
          </section>
          <section className="card p-5 space-y-4">
            <AdminVideoProvidersPanel />
          </section>
        </div>
      : null}

      {tab === "cta" ?
        <div className="grid lg:grid-cols-2 gap-6">
          <section className="card p-5 space-y-4">
            <Toggle
              label="Show expired-subscription partner button"
              value={cta.enabled}
              onChange={(v) =>
                setCta((c) => ({
                  ...c,
                  enabled: v,
                  ctaHeadline:
                    v && !c.ctaHeadline.trim() ? EXPIRED_CTA_DEFAULT_HEADLINE : c.ctaHeadline,
                  buttonLabel:
                    v && !c.buttonLabel.trim() ? EXPIRED_CTA_DEFAULT_BUTTON_LABEL : c.buttonLabel,
                }))
              }
            />
            <Field
              label={cta.enabled ? "Headline (required)" : "Headline"}
              value={cta.ctaHeadline}
              onChange={(v) => setCta((c) => ({ ...c, ctaHeadline: v }))}
            />
            <Field label="Subtext (optional)" value={cta.ctaSubtext} onChange={(v) => setCta((c) => ({ ...c, ctaSubtext: v }))} />
            <Field
              label={cta.enabled ? "Button label (required)" : "Button label"}
              value={cta.buttonLabel}
              onChange={(v) => setCta((c) => ({ ...c, buttonLabel: v }))}
            />
            <Field
              label="Target URL (https only)"
              value={cta.url}
              onChange={(v) => {
                setCtaSaveError(null);
                setCta((c) => ({ ...c, url: v }));
              }}
              placeholder="https://example.com/offer"
            />
            <Field
              label="Badge (optional)"
              value={cta.buttonBadge}
              onChange={(v) => setCta((c) => ({ ...c, buttonBadge: v }))}
            />
            {ctaSaveError ? (
              <p className="text-sm text-(--danger) font-medium" role="alert">
                {ctaSaveError}
              </p>
            ) : null}
            {ctaSaveOk ? (
              <p className="text-sm text-(--brand)" role="status">
                {ctaSaveOk}
              </p>
            ) : null}
            <button
              type="button"
              disabled={busy}
              onClick={() => void saveCta()}
              className="px-4 py-2 rounded-lg btn-brand text-sm font-medium disabled:opacity-50"
            >
              Save CTA
            </button>
          </section>
          <section className="card p-5">
            <h3 className="font-semibold mb-4">Live preview</h3>
            <ExpiredCtaPreview preview={ctaPreview} />
          </section>
        </div>
      : null}

      {!stats && !statsError ?
        <CustomLoader />
      : null}
    </div>
  );
}

function CustomLoader() {
  return (
    <div className="flex justify-center py-16">
      <Loader2 className="size-8 animate-spin text-(--brand)" aria-label="Loading" />
    </div>
  );
}

function StatCard({
  label,
  value,
  hint,
  icon: Icon,
}: {
  label: string;
  value: string;
  hint?: string;
  icon?: typeof Users;
}) {
  return (
    <div className="card p-4">
      <div className="flex items-center gap-2 text-(--text-dim) text-xs uppercase tracking-wide">
        {Icon ? <Icon className="size-3.5" /> : null}
        {label}
      </div>
      <div className="text-2xl font-semibold mt-1">{value}</div>
      {hint ? <div className="text-xs text-(--text-muted) mt-1">{hint}</div> : null}
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <>
      <dt className="text-(--text-muted)">{label}</dt>
      <dd className="text-(--text)">{value}</dd>
    </>
  );
}

function Field({
  label,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  return (
    <label className="block text-sm">
      <span className="text-(--text-dim)">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="mt-1 w-full h-10 rounded-lg bg-(--bg-3) border border-(--line) px-3"
      />
    </label>
  );
}

function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex items-center justify-between gap-4 cursor-pointer select-none">
      <span className="text-sm">{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={value}
        onClick={() => onChange(!value)}
        className={cn(
          "relative h-7 w-12 rounded-full transition-colors",
          value ? "bg-(--brand)" : "bg-(--bg-3) ring-1 ring-(--line)"
        )}
      >
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-6 rounded-full bg-white shadow transition-transform",
            value && "translate-x-5"
          )}
        />
      </button>
    </label>
  );
}

function JobTable({
  jobs,
  onStop,
  busy,
}: {
  jobs: StatsPayload["transcodes"]["vod"]["jobs"];
  onStop: (key: string) => void;
  busy: boolean;
}) {
  if (jobs.length === 0) {
    return <p className="text-sm text-(--text-dim)">No VOD transcode jobs in memory.</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-xs">
        <thead className="text-(--text-muted) border-b border-(--line)">
          <tr>
            <th className="text-left py-2 pr-2">Key</th>
            <th className="text-left py-2 pr-2">State</th>
            <th className="text-left py-2 pr-2">ffmpeg</th>
            <th className="text-left py-2 pr-2">Viewer</th>
            <th className="text-left py-2 pr-2">Age</th>
            <th className="py-2" />
          </tr>
        </thead>
        <tbody>
          {jobs.map((j) => (
            <tr key={j.key} className="border-b border-(--line)/50 font-mono">
              <td className="py-2 pr-2 max-w-[8rem] truncate" title={j.key}>
                {j.key.slice(0, 16)}
              </td>
              <td className="py-2 pr-2">{j.state}</td>
              <td className="py-2 pr-2">
                {j.ffmpegRunning ? `pid ${j.ffmpegPid}` : "—"}
              </td>
              <td className="py-2 pr-2">{j.viewerActive ? "yes" : "no"}</td>
              <td className="py-2 pr-2">{Math.round(j.ageMs / 1000)}s</td>
              <td className="py-2 text-right">
                {j.ffmpegRunning ?
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => onStop(j.key)}
                    className="text-(--danger) hover:underline disabled:opacity-50"
                  >
                    Stop
                  </button>
                : null}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}