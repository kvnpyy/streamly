import "server-only";

import { getDb } from "@/db";
import { videoProviders } from "@/db/schema";
import { eq } from "drizzle-orm";
import { randomUUID } from "node:crypto";
import {
  validateProviderUrlTemplate,
} from "@/lib/video-providers/template";
import { readVideoProvidersSiteOptions } from "@/lib/video-providers/settings";
import type { VideoProviderKind, VideoProviderRow } from "@/lib/video-providers/types";
import { recordUptimeOutcome, uptimePercentage } from "@/lib/video-providers/uptime";

function rowFromDb(r: typeof videoProviders.$inferSelect): VideoProviderRow {
  return {
    id: r.id,
    providerName: r.providerName,
    kind: r.kind === "embed" ? "embed" : "hls",
    baseUrlTemplate: r.baseUrlTemplate,
    tvUrlTemplate: r.tvUrlTemplate,
    priorityWeight: r.priorityWeight,
    isActive: r.isActive,
    healthCheckMediaId: r.healthCheckMediaId,
    lastStatus:
      r.lastStatus === "up" || r.lastStatus === "down" || r.lastStatus === "degraded"
        ? r.lastStatus
        : null,
    lastLatencyMs: r.lastLatencyMs ?? null,
    lastCheckedAt: r.lastCheckedAt ?? null,
    uptimeRing: r.uptimeRing ?? "",
    uptimeSuccessCount: r.uptimeSuccessCount ?? 0,
    uptimeWindowCount: r.uptimeWindowCount ?? 0,
    consecutiveFailures: r.consecutiveFailures ?? 0,
    embedSandbox: r.embedSandbox !== false,
    createdAt: r.createdAt,
    updatedAt: r.updatedAt,
  };
}

export function providerUptimePercent(row: VideoProviderRow): number {
  return uptimePercentage({
    ring: row.uptimeRing,
    successCount: row.uptimeSuccessCount,
    windowCount: row.uptimeWindowCount,
  });
}

export async function listVideoProviders(): Promise<VideoProviderRow[]> {
  const db = getDb();
  const rows = await db.select().from(videoProviders);
  return rows
    .map(rowFromDb)
    .sort(
      (a, b) =>
        b.priorityWeight - a.priorityWeight ||
        a.providerName.localeCompare(b.providerName)
    );
}

export async function getVideoProviderById(
  id: string
): Promise<VideoProviderRow | null> {
  const db = getDb();
  const rows = await db
    .select()
    .from(videoProviders)
    .where(eq(videoProviders.id, id))
    .limit(1);
  return rows[0] ? rowFromDb(rows[0]) : null;
}

export type VideoProviderInput = {
  id?: string;
  providerName: string;
  kind: VideoProviderKind;
  baseUrlTemplate: string;
  tvUrlTemplate: string;
  priorityWeight: number;
  isActive: boolean;
  healthCheckMediaId: string;
  embedSandbox: boolean;
};

export async function validateVideoProvidersPayload(
  body: unknown
): Promise<
  { ok: true; value: VideoProviderInput[] } | { ok: false; error: string }
> {
  if (!Array.isArray(body)) return { ok: false, error: "Expected an array" };
  const opts = await readVideoProvidersSiteOptions();
  const out: VideoProviderInput[] = [];
  for (const row of body) {
    if (!row || typeof row !== "object") {
      return { ok: false, error: "Invalid provider row" };
    }
    const o = row as Record<string, unknown>;
    const name = String(o.providerName ?? o.provider_name ?? "").trim();
    if (!name) return { ok: false, error: "Each provider needs a name" };
    const kindRaw = String(o.kind ?? "hls").trim();
    const kind: VideoProviderKind = kindRaw === "embed" ? "embed" : "hls";
    const movie = String(o.baseUrlTemplate ?? o.base_url_template ?? "").trim();
    const tv = String(o.tvUrlTemplate ?? o.tv_url_template ?? "").trim();
    const movieOk = validateProviderUrlTemplate(movie, {
      httpAllowlistHosts: opts.httpAllowlistHosts,
    });
    if (!movieOk.ok) {
      return { ok: false, error: `${name} movie template: ${movieOk.error}` };
    }
    const tvOk = validateProviderUrlTemplate(tv, {
      httpAllowlistHosts: opts.httpAllowlistHosts,
    });
    if (!tvOk.ok) {
      return { ok: false, error: `${name} TV template: ${tvOk.error}` };
    }
    const healthId = String(o.healthCheckMediaId ?? o.health_check_media_id ?? "550").trim();
    if (!/^\d+$/.test(healthId)) {
      return { ok: false, error: `${name}: health check media id must be numeric` };
    }
    out.push({
      id: String(o.id ?? randomUUID()),
      providerName: name.slice(0, 80),
      kind,
      baseUrlTemplate: movieOk.template,
      tvUrlTemplate: tvOk.template,
      priorityWeight: Number.isFinite(Number(o.priorityWeight))
        ? Math.floor(Number(o.priorityWeight))
        : 100,
      isActive: o.isActive !== false && o.is_active !== false,
      healthCheckMediaId: healthId.slice(0, 32),
      embedSandbox: o.embedSandbox !== false && o.embed_sandbox !== false,
    });
  }
  return { ok: true, value: out };
}

export async function saveVideoProviders(
  inputs: VideoProviderInput[]
): Promise<VideoProviderRow[]> {
  const db = getDb();
  const existing = await listVideoProviders();
  const existingById = new Map(existing.map((r) => [r.id, r]));
  const nextIds = new Set(inputs.map((i) => i.id!));
  const now = new Date();

  for (const old of existing) {
    if (!nextIds.has(old.id)) {
      await db.delete(videoProviders).where(eq(videoProviders.id, old.id));
    }
  }

  for (let i = 0; i < inputs.length; i++) {
    const input = inputs[i]!;
    const id = input.id ?? randomUUID();
    const prev = existingById.get(id);
    await db
      .insert(videoProviders)
      .values({
        id,
        providerName: input.providerName,
        kind: input.kind,
        baseUrlTemplate: input.baseUrlTemplate,
        tvUrlTemplate: input.tvUrlTemplate,
        priorityWeight: input.priorityWeight,
        isActive: input.isActive,
        healthCheckMediaId: input.healthCheckMediaId,
        lastStatus: prev?.lastStatus ?? null,
        lastLatencyMs: prev?.lastLatencyMs ?? null,
        lastCheckedAt: prev?.lastCheckedAt ?? null,
        uptimeRing: prev?.uptimeRing ?? "",
        uptimeSuccessCount: prev?.uptimeSuccessCount ?? 0,
        uptimeWindowCount: prev?.uptimeWindowCount ?? 0,
        consecutiveFailures: prev?.consecutiveFailures ?? 0,
        embedSandbox: input.embedSandbox,
        createdAt: prev?.createdAt ?? now,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: videoProviders.id,
        set: {
          providerName: input.providerName,
          kind: input.kind,
          baseUrlTemplate: input.baseUrlTemplate,
          tvUrlTemplate: input.tvUrlTemplate,
          priorityWeight: input.priorityWeight,
          isActive: input.isActive,
          healthCheckMediaId: input.healthCheckMediaId,
          embedSandbox: input.embedSandbox,
          updatedAt: now,
        },
      });
  }

  return listVideoProviders();
}

export async function recordProviderHealthCheckResult(input: {
  providerId: string;
  ok: boolean;
  latencyMs: number;
}): Promise<void> {
  const db = getDb();
  const row = await getVideoProviderById(input.providerId);
  if (!row) return;
  const nextWindow = recordUptimeOutcome(
    {
      ring: row.uptimeRing,
      successCount: row.uptimeSuccessCount,
      windowCount: row.uptimeWindowCount,
    },
    input.ok
  );
  const consecutiveFailures = input.ok ? 0 : row.consecutiveFailures + 1;
  let lastStatus: "up" | "down" | "degraded" = input.ok ? "up" : "down";
  if (input.ok && input.latencyMs > 4_000) {
    lastStatus = "degraded";
  }
  await db
    .update(videoProviders)
    .set({
      lastStatus,
      lastLatencyMs: Math.max(0, Math.round(input.latencyMs)),
      lastCheckedAt: new Date(),
      uptimeRing: nextWindow.ring,
      uptimeSuccessCount: nextWindow.successCount,
      uptimeWindowCount: nextWindow.windowCount,
      consecutiveFailures,
      updatedAt: new Date(),
    })
    .where(eq(videoProviders.id, input.providerId));
}