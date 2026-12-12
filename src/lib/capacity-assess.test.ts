import { describe, expect, it } from "vitest";
import { assessCapacity } from "./capacity-assess";

function samples(n: number, overrides: Partial<{ ram: number; cpu: number; disk: number; egress: number; swap: number; active: number }>) {
  return Array.from({ length: n }, (_, i) => ({
    ts: new Date(Date.UTC(2026, 0, 1, 0, i * 5)).toISOString(),
    ramUsedPct: overrides.ram ?? 40,
    cpuPct: overrides.cpu ?? 20,
    diskUsedPct: overrides.disk ?? 30,
    swapUsedMb: overrides.swap ?? 0,
    egressMbps: overrides.egress ?? 10,
    streamActive: overrides.active ?? 1,
    streamRpm: 120,
  }));
}

describe("assessCapacity", () => {
  it("asks for more baseline samples when history is short", () => {
    const r = assessCapacity({
      samples: samples(10, {}),
      vps: { ramGb: 8, bandwidthMbps: 400 },
    });
    expect(r.overall).toBe("ok");
    expect(r.findings.some((f) => f.id === "baseline")).toBe(true);
  });

  it("flags high RAM", () => {
    const r = assessCapacity({
      samples: samples(60, { ram: 92 }),
      vps: { ramGb: 8, bandwidthMbps: 400 },
    });
    expect(r.findings.some((f) => f.id === "ram" && f.signal === "upgrade_now")).toBe(
      true
    );
    expect(r.overall).toBe("upgrade_now");
  });

  it("flags bandwidth pressure", () => {
    const r = assessCapacity({
      samples: samples(60, { egress: 360 }),
      vps: { ramGb: 8, bandwidthMbps: 400 },
    });
    expect(r.findings.some((f) => f.id === "bandwidth")).toBe(true);
    expect(["upgrade_soon", "upgrade_now"]).toContain(r.overall);
  });

  it("scores disk from the latest sample, not the window max", () => {
    const filled = samples(59, { disk: 100 });
    const afterPrune = samples(1, { disk: 41 }).map((s) => ({
      ...s,
      ts: new Date(Date.UTC(2026, 0, 1, 5, 0)).toISOString(),
    }));
    const r = assessCapacity({
      samples: [...filled, ...afterPrune],
      vps: { ramGb: 8, bandwidthMbps: 400 },
    });
    expect(r.stats.diskUsedPct).toBe(41);
    expect(r.findings.some((f) => f.id === "disk")).toBe(false);
  });

  it("reports healthy when metrics are low", () => {
    const r = assessCapacity({
      samples: samples(60, { ram: 35, cpu: 15, egress: 8, active: 2 }),
      vps: { ramGb: 8, bandwidthMbps: 400 },
    });
    expect(r.overall).toBe("ok");
    expect(r.findings.some((f) => f.id === "healthy")).toBe(true);
  });

  it("does NOT trigger upgrade_soon for short CPU bursts on low baseline", () => {
    // Simulate: ~1% baseline CPU with two short 5-10 minute bursts at 99%
    // (like niced ffmpeg transcodes). Rolling 30-minute averages should
    // smooth these out below the 90% threshold.
    const baseline = Array.from({ length: 60 }, (_, i) => ({
      ts: new Date(Date.UTC(2026, 0, 1, 0, i * 5)).toISOString(),
      ramUsedPct: 40,
      cpuPct: 1,
      diskUsedPct: 30,
      swapUsedMb: 0,
      egressMbps: 10,
      streamActive: 1,
      streamRpm: 120,
    }));
    // First burst: 2 samples (10 minutes) at 99%
    baseline[10]!.cpuPct = 99;
    baseline[11]!.cpuPct = 99;
    // Second burst: 1 sample (5 minutes) at 99%
    baseline[40]!.cpuPct = 99;

    const r = assessCapacity({
      samples: baseline,
      vps: { ramGb: 8, bandwidthMbps: 400 },
    });
    // CPU p95 should be well below 90% due to rolling averages
    expect(r.stats.cpuPctP95).toBeLessThan(90);
    expect(r.findings.some((f) => f.id === "cpu" && f.signal === "upgrade_soon")).toBe(
      false
    );
  });

  it("triggers upgrade_soon when CPU is sustained at >=95% for most samples", () => {
    // Simulate sustained high CPU: 50 out of 60 samples at 95%+
    const sustained = Array.from({ length: 60 }, (_, i) => ({
      ts: new Date(Date.UTC(2026, 0, 1, 0, i * 5)).toISOString(),
      ramUsedPct: 40,
      cpuPct: i < 50 ? 95 : 20,
      diskUsedPct: 30,
      swapUsedMb: 0,
      egressMbps: 10,
      streamActive: 1,
      streamRpm: 120,
    }));

    const r = assessCapacity({
      samples: sustained,
      vps: { ramGb: 8, bandwidthMbps: 400 },
    });
    // CPU p95 should be >=90% triggering upgrade_soon
    expect(r.stats.cpuPctP95).toBeGreaterThanOrEqual(90);
    expect(r.findings.some((f) => f.id === "cpu" && f.signal === "upgrade_soon")).toBe(
      true
    );
  });
});
