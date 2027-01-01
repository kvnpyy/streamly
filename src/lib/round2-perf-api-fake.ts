import "server-only";

export function round2PerfStreamSourcesAccessPayload() {
  return {
    canUse: true,
    sourcesMode: true,
    grantedSources: [{ id: "audit", name: "Audit" }],
    iptvFallbackEnabled: true,
    ready: true,
  };
}