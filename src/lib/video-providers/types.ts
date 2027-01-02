export type VideoProviderKind = "embed" | "hls";

export type VideoProviderRow = {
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
  lastCheckedAt: Date | null;
  uptimeRing: string;
  uptimeSuccessCount: number;
  uptimeWindowCount: number;
  consecutiveFailures: number;
  embedSandbox: boolean;
  createdAt: Date;
  updatedAt: Date;
};

export type ResolvedVideoProviderStream = {
  providerId: string;
  kind: VideoProviderKind;
  url: string;
  providerName: string;
  latencyMs: number;
  priorityWeight: number;
  healthDown: boolean;
  embedSandbox: boolean;
};