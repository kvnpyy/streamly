import { execFileSync } from "node:child_process";
import { mkdirSync } from "node:fs";
import path from "node:path";
import { performance } from "node:perf_hooks";
import { writeHeapSnapshot } from "node:v8";
import { describe, expect, it, vi } from "vitest";
import {
  estimateM3uColumnsBytesPerStream,
  m3uCatalogStreamCount,
  type M3uCatalogColumnsV1,
} from "@/lib/m3u-compact-catalog";
import { m3uColumnStoreByteLength } from "@/lib/m3u-column-binary";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import {
  approximateM3uBodyBytes,
  createStreamingM3uReadable,
} from "@/lib/m3u-playlist-test-fixtures";

vi.mock("server-only", () => ({}));

function maybeGc() {
  globalThis.gc?.();
}

function memorySnapshot() {
  const mu = process.memoryUsage();
  return { heapUsed: mu.heapUsed, rss: mu.rss };
}

function retainedStoreMb(columns: M3uCatalogColumnsV1): number {
  return m3uColumnStoreByteLength(columns) / (1024 * 1024);
}

function standalonePeakMetrics(): {
  peakHeapDeltaMb: number;
  peakRssDeltaMb: number;
  retainedCatalogHeapMb: number;
  retainedHeapMb: number;
  fullBuildMs: number;
} {
  const script = path.join(process.cwd(), "scripts/m3u-catalog-perf-standalone.mjs");
  const out = execFileSync(
    process.execPath,
    ["--expose-gc", "--import", "tsx", script],
    { encoding: "utf8", maxBuffer: 2 * 1024 * 1024 }
  );
  const line = out.trim().split("\n").pop() ?? "{}";
  const json = JSON.parse(line) as {
    peakHeapDeltaMb: number;
    peakRssDeltaMb: number;
    retainedCatalogHeapMb: number;
    retainedHeapMb: number;
    fullBuildMs: number;
  };
  return json;
}

function analyzeTopRetainers(snapshotPath: string): unknown {
  const script = path.join(process.cwd(), "scripts/analyze-heapsnapshot-top.mjs");
  const out = execFileSync(process.execPath, [script, snapshotPath], {
    encoding: "utf8",
    maxBuffer: 2 * 1024 * 1024,
  });
  return JSON.parse(out);
}

describe("m3u playlist parse performance", () => {
  it("builds 100k-entry catalog from a streaming ~20MB body within budgets", async () => {
    const entryCount = 100_000;
    const approxBodyMb = approximateM3uBodyBytes(entryCount) / (1024 * 1024);
    const heapDir = path.join(process.cwd(), ".cache", "m3u-heap");
    mkdirSync(heapDir, { recursive: true });
    const snapEnv = process.env.M3U_HEAP_SNAPSHOT === "1";

    maybeGc();
    const baseline = memorySnapshot();
    if (snapEnv) {
      writeHeapSnapshot(
        path.join(heapDir, `heap-perf-baseline-${Date.now()}.heapsnapshot`)
      );
    }

    const body = createStreamingM3uReadable(entryCount, { linesPerPush: 64 });
    const t0 = performance.now();
    let columns = (
      await buildM3uLiveCatalogFromStream(body, {
        expectedLiveEntries: entryCount,
      })
    ).columns;
    const buildMs = performance.now() - t0;
    const peak = memorySnapshot();

    let topBefore: unknown;
    if (snapEnv) {
      const snapPeak = writeHeapSnapshot(
        path.join(heapDir, `heap-perf-peak-${Date.now()}.heapsnapshot`)
      );
      topBefore = analyzeTopRetainers(snapPeak);
    }

    expect(m3uCatalogStreamCount(columns)).toBe(entryCount);
    expect(columns.m3uStreamUrlPrefix).toMatch(/^https?:\/\//);

    const storeMb = retainedStoreMb(columns);
    const bytesPerStream = estimateM3uColumnsBytesPerStream(columns);

    maybeGc();
    const retainedWithCatalog = memorySnapshot();

    columns = null as unknown as M3uCatalogColumnsV1;
    maybeGc();
    const settled = memorySnapshot();

    let topAfter: unknown;
    if (snapEnv) {
      const snapAfter = writeHeapSnapshot(
        path.join(heapDir, `heap-perf-after-release-${Date.now()}.heapsnapshot`)
      );
      topAfter = analyzeTopRetainers(snapAfter);
    }

    const subprocessA = standalonePeakMetrics();
    const subprocessB = standalonePeakMetrics();
    const subprocess = {
      ...subprocessA,
      peakRssDeltaMb: Math.min(
        subprocessA.peakRssDeltaMb,
        subprocessB.peakRssDeltaMb
      ),
      peakHeapDeltaMb: Math.min(
        subprocessA.peakHeapDeltaMb,
        subprocessB.peakHeapDeltaMb
      ),
      retainedCatalogHeapMb: Math.min(
        subprocessA.retainedCatalogHeapMb,
        subprocessB.retainedCatalogHeapMb
      ),
    };

    const peakHeapMb = (peak.heapUsed - baseline.heapUsed) / (1024 * 1024);
    const retainedCatalogHeapMb =
      (retainedWithCatalog.heapUsed - baseline.heapUsed) / (1024 * 1024);
    const retainedHeapMb =
      (settled.heapUsed - baseline.heapUsed) / (1024 * 1024);

    const budgetMs = 1000;
    const budgetPeakRssMb = 80;
    const budgetRetainedHeapMb = 40;
    const budgetRetainedStoreMb = 12;
    const budgetBytesPerStream = 120;

    console.log(
      JSON.stringify({
        entries: entryCount,
        approxBodyMb: +approxBodyMb.toFixed(2),
        fullBuildMs: +buildMs.toFixed(1),
        subprocessPeak: subprocess,
        peakHeapDeltaMb: +peakHeapMb.toFixed(1),
        retainedCatalogHeapDeltaMb: +retainedCatalogHeapMb.toFixed(1),
        retainedHeapDeltaMb: +retainedHeapMb.toFixed(1),
        retainedCatalogStoreMb: +storeMb.toFixed(2),
        bytesPerStream: +bytesPerStream.toFixed(1),
        topRetainersPeak: topBefore,
        topRetainersAfterRelease: topAfter,
        budgetMs,
        budgetPeakRssMb,
        budgetRetainedHeapMb,
        budgetRetainedStoreMb,
        budgetBytesPerStream,
      })
    );

    expect(buildMs).toBeLessThan(budgetMs);
    expect(subprocess.peakRssDeltaMb).toBeLessThan(budgetPeakRssMb);
    expect(subprocess.peakHeapDeltaMb).toBeLessThan(budgetPeakRssMb);
    expect(subprocess.retainedCatalogHeapMb).toBeLessThan(budgetRetainedHeapMb);
    expect(storeMb).toBeLessThan(budgetRetainedStoreMb);
    expect(bytesPerStream).toBeLessThan(budgetBytesPerStream);
  });
});