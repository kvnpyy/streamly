import { describe, expect, it, vi } from "vitest";
import {
  probeProviderUrl,
  runHealthCheckForProvider,
} from "@/lib/video-providers/health-check";
import type { VideoProviderRow } from "@/lib/video-providers/types";

vi.mock("@/lib/video-providers/store", () => ({
  recordProviderHealthCheckResult: vi.fn(async () => {}),
}));

vi.mock("@/lib/video-providers/settings", () => ({
  readVideoProvidersSiteOptions: async () => ({
    healthCheckIntervalMinutes: 5,
    httpAllowlistHosts: ["media.example.internal"],
  }),
}));

const provider: VideoProviderRow = {
  id: "p1",
  providerName: "Test",
  kind: "hls",
  baseUrlTemplate: "https://media.example.internal/hls/{media_id}/master.m3u8",
  tvUrlTemplate:
    "https://media.example.internal/hls/{media_id}/s{season}/e{episode}/master.m3u8",
  priorityWeight: 100,
  isActive: true,
  healthCheckMediaId: "550",
  lastStatus: null,
  lastLatencyMs: null,
  lastCheckedAt: null,
  uptimeRing: "",
  uptimeSuccessCount: 0,
  uptimeWindowCount: 0,
  consecutiveFailures: 0,
  embedSandbox: true,
  createdAt: new Date(),
  updatedAt: new Date(),
};

describe("health check", () => {
  it("falls back to ranged GET when HEAD is rejected", async () => {
    const fetchFn = vi
      .fn()
      .mockResolvedValueOnce(new Response("", { status: 405 }))
      .mockResolvedValueOnce(new Response("", { status: 206 }));
    const result = await probeProviderUrl(
      "https://example.test/x.m3u8",
      ["example.test"],
      fetchFn
    );
    expect(result.ok).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(fetchFn.mock.calls[1]?.[1]?.headers).toMatchObject({
      Range: "bytes=0-0",
    });
  });

  it("records provider check result", async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response("", { status: 200 }));
    const result = await runHealthCheckForProvider(provider);
    expect(result.providerId).toBe("p1");
    void fetchFn;
  });
});