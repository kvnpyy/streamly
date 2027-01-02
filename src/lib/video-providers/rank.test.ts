import { describe, expect, it } from "vitest";
import { isProviderHealthDown, rankVideoProviderRows } from "@/lib/video-providers/rank";
import type { VideoProviderRow } from "@/lib/video-providers/types";

function row(
  partial: Partial<VideoProviderRow> & { url: string | null }
): VideoProviderRow & { url: string | null } {
  const now = new Date();
  return {
    id: partial.id ?? "p1",
    providerName: partial.providerName ?? "P",
    kind: partial.kind ?? "hls",
    baseUrlTemplate: "",
    tvUrlTemplate: "",
    priorityWeight: partial.priorityWeight ?? 100,
    isActive: partial.isActive ?? true,
    healthCheckMediaId: "550",
    lastStatus: partial.lastStatus ?? null,
    lastLatencyMs: partial.lastLatencyMs ?? null,
    lastCheckedAt: null,
    uptimeRing: "",
    uptimeSuccessCount: 0,
    uptimeWindowCount: 0,
    consecutiveFailures: partial.consecutiveFailures ?? 0,
    embedSandbox: partial.embedSandbox ?? true,
    createdAt: now,
    updatedAt: now,
    url: partial.url,
  };
}

describe("rankVideoProviderRows", () => {
  it("pushes unhealthy providers to the end", () => {
    const ranked = rankVideoProviderRows([
      row({ id: "down", url: "https://a", lastStatus: "down", priorityWeight: 500 }),
      row({ id: "up", url: "https://b", lastStatus: "up", priorityWeight: 100 }),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["up", "down"]);
  });

  it("sorts by weight then latency among healthy rows", () => {
    const ranked = rankVideoProviderRows([
      row({
        id: "slow",
        url: "https://a",
        lastStatus: "up",
        priorityWeight: 200,
        lastLatencyMs: 400,
      }),
      row({
        id: "fast",
        url: "https://b",
        lastStatus: "up",
        priorityWeight: 200,
        lastLatencyMs: 50,
      }),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(["fast", "slow"]);
  });

  it("marks consecutive failures as down", () => {
    expect(isProviderHealthDown(row({ url: "x", consecutiveFailures: 3 }))).toBe(
      true
    );
  });
});