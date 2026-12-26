import { describe, expect, it, vi } from "vitest";
import {
  collectOwnedFfmpegPids,
  findUnownedFfmpegPids,
  shouldAbortTranscodeSpawn,
  shouldRespawnTranscodeAfterExit,
  shouldSuppressTranscodeExitContinue,
  transcodeStopReasonFromWhy,
  TranscodeSpawnGate,
} from "./vod-transcode-lifecycle";

describe("transcodeStopReasonFromWhy", () => {
  it("classifies seek wipes and evictions as non-respawning stops", () => {
    expect(transcodeStopReasonFromWhy("seek-sibling")).toBe("wiped");
    expect(transcodeStopReasonFromWhy("evicted-for=abc")).toBe("evicted");
    expect(transcodeStopReasonFromWhy("idle")).toBe("idle");
    expect(transcodeStopReasonFromWhy("respawn")).toBe("handoff");
  });
});

describe("shouldSuppressTranscodeExitContinue", () => {
  it("only allows natural exits to auto-continue", () => {
    expect(shouldSuppressTranscodeExitContinue("natural")).toBe(false);
    expect(shouldSuppressTranscodeExitContinue("wiped")).toBe(true);
    expect(shouldSuppressTranscodeExitContinue("evicted")).toBe(true);
    expect(shouldSuppressTranscodeExitContinue("handoff")).toBe(true);
  });
});

describe("shouldRespawnTranscodeAfterExit", () => {
  it("does not respawn wiped, evicted, or idle-stopped jobs", () => {
    expect(
      shouldRespawnTranscodeAfterExit({
        suppressExitContinue: true,
        viewerActive: true,
        playlistComplete: false,
        jobAborted: false,
      })
    ).toBe(false);
    expect(
      shouldRespawnTranscodeAfterExit({
        suppressExitContinue: false,
        viewerActive: false,
        playlistComplete: false,
        jobAborted: false,
      })
    ).toBe(false);
    expect(
      shouldRespawnTranscodeAfterExit({
        suppressExitContinue: false,
        viewerActive: true,
        playlistComplete: false,
        jobAborted: true,
      })
    ).toBe(false);
  });

  it("continues encoding when the viewer is active and the exit was natural", () => {
    expect(
      shouldRespawnTranscodeAfterExit({
        suppressExitContinue: false,
        viewerActive: true,
        playlistComplete: false,
        jobAborted: false,
      })
    ).toBe(true);
  });
});

describe("shouldAbortTranscodeSpawn", () => {
  it("aborts when a seek-sibling wipe bumped the spawn epoch", () => {
    expect(
      shouldAbortTranscodeSpawn({
        jobAborted: false,
        jobStillRegistered: true,
        spawnEpoch: 2,
        expectedEpoch: 1,
      })
    ).toBe(true);
    expect(
      shouldAbortTranscodeSpawn({
        jobAborted: true,
        jobStillRegistered: true,
        spawnEpoch: 1,
        expectedEpoch: 1,
      })
    ).toBe(true);
    expect(
      shouldAbortTranscodeSpawn({
        jobAborted: false,
        jobStillRegistered: false,
        spawnEpoch: 1,
        expectedEpoch: 1,
      })
    ).toBe(true);
  });
});

describe("orphan pid helpers", () => {
  it("finds ffmpeg pids not owned by tracked jobs", () => {
    const owned = collectOwnedFfmpegPids([
      { proc: { pid: 100 } },
      { proc: null },
    ]);
    expect(findUnownedFfmpegPids(owned, [100, 101, 102])).toEqual([101, 102]);
  });
});

describe("TranscodeSpawnGate", () => {
  it("serializes launches so concurrent seeks cannot pass the cap", async () => {
    let running = 0;
    const gate = new TranscodeSpawnGate(
      () => 2,
      () => running
    );
  const acquired: boolean[] = [];

    const launch = async () => {
      if (!(await gate.acquire())) {
        acquired.push(false);
        return;
      }
      acquired.push(true);
      running += 1;
      gate.releaseReservation();
      expect(running).toBeLessThanOrEqual(2);
      await new Promise((r) => setTimeout(r, 30));
      running -= 1;
      gate.notifySlotFreed();
    };

    await Promise.all([launch(), launch(), launch(), launch()]);
    expect(acquired.filter(Boolean)).toHaveLength(4);
    expect(running).toBe(0);
    expect(gate.slotsInUse()).toBe(0);
  });

});