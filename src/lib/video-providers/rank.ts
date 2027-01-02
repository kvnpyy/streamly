import type { VideoProviderRow } from "@/lib/video-providers/types";
import type { ResolvedVideoProviderStream } from "@/lib/video-providers/types";

export function isProviderHealthDown(row: VideoProviderRow): boolean {
  if (!row.isActive) return true;
  if (row.lastStatus === "down") return true;
  if (row.consecutiveFailures >= 3) return true;
  return false;
}

export function rankVideoProviderRows<
  T extends VideoProviderRow & { url: string | null }
>(rows: T[]): T[] {
  return [...rows]
    .filter((r) => r.isActive && r.url)
    .sort((a, b) => {
      const downA = isProviderHealthDown(a) ? 1 : 0;
      const downB = isProviderHealthDown(b) ? 1 : 0;
      if (downA !== downB) return downA - downB;
      const weightDelta = b.priorityWeight - a.priorityWeight;
      if (weightDelta !== 0) return weightDelta;
      const latA = a.lastLatencyMs ?? 99_999;
      const latB = b.lastLatencyMs ?? 99_999;
      if (latA !== latB) return latA - latB;
      return a.providerName.localeCompare(b.providerName);
    });
}

export function toResolvedStreams(
  ranked: Array<VideoProviderRow & { url: string }>
): ResolvedVideoProviderStream[] {
  return ranked.map((r) => ({
    providerId: r.id,
    kind: r.kind,
    url: r.url,
    providerName: r.providerName,
    latencyMs: r.lastLatencyMs ?? 99_999,
    priorityWeight: r.priorityWeight,
    healthDown: isProviderHealthDown(r),
    embedSandbox: r.embedSandbox,
  }));
}