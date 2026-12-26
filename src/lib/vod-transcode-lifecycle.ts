export type TranscodeStopReason =
  | "natural"
  | "idle"
  | "evicted"
  | "wiped"
  | "warm-abandoned"
  | "provider-slot"
  | "handoff";

const HANDOFF_WHYS = new Set(["respawn", "resume", "contiguity-heal"]);

export function transcodeStopReasonFromWhy(why: string): TranscodeStopReason {
  if (HANDOFF_WHYS.has(why) || why.startsWith("contiguity-heal")) {
    return "handoff";
  }
  if (
    why === "idle" ||
    why === "warm-abandoned" ||
    why.startsWith("provider-slot-for")
  ) {
    if (why === "idle") return "idle";
    if (why === "warm-abandoned") return "warm-abandoned";
    return "provider-slot";
  }
  if (why.startsWith("evicted-for")) return "evicted";
  if (
    why === "seek-sibling" ||
    why === "offset-mismatch" ||
    why === "failed-no-playlist" ||
    why === "hydrate-stale" ||
    why === "rebuild" ||
    why === "reset" ||
    why === "disk-pressure" ||
    why === "unplayable-output" ||
    why === "soft-reset"
  ) {
    return "wiped";
  }
  return "natural";
}

export function shouldSuppressTranscodeExitContinue(
  reason: TranscodeStopReason
): boolean {
  return reason !== "natural";
}

export function shouldRespawnTranscodeAfterExit(opts: {
  suppressExitContinue: boolean;
  viewerActive: boolean;
  playlistComplete: boolean;
  jobAborted: boolean;
}): boolean {
  if (opts.jobAborted || opts.suppressExitContinue) return false;
  if (opts.playlistComplete) return false;
  return opts.viewerActive;
}

export function shouldAbortTranscodeSpawn(opts: {
  jobAborted: boolean;
  jobStillRegistered: boolean;
  spawnEpoch: number;
  expectedEpoch: number;
}): boolean {
  if (opts.jobAborted) return true;
  if (!opts.jobStillRegistered) return true;
  if (opts.spawnEpoch !== opts.expectedEpoch) return true;
  return false;
}

export function collectOwnedFfmpegPids(
  jobs: ReadonlyArray<{ proc: { pid?: number } | null }>
): Set<number> {
  const out = new Set<number>();
  for (const job of jobs) {
    const pid = job.proc?.pid;
    if (pid != null && pid > 0) out.add(pid);
  }
  return out;
}

export function findUnownedFfmpegPids(
  owned: ReadonlySet<number>,
  discovered: ReadonlyArray<number>
): number[] {
  return discovered.filter((pid) => pid > 0 && !owned.has(pid));
}

/** Reserve a transcode slot while async work runs before `job.proc` is set. */
export class TranscodeSpawnGate {
  private pendingLaunches = 0;
  private readonly waiters: Array<() => void> = [];
  private mutex: Promise<void> = Promise.resolve();

  constructor(
    private readonly maxJobs: () => number,
    private readonly runningCount: () => number
  ) {}

  slotsInUse(): number {
    return this.runningCount() + this.pendingLaunches;
  }

  async acquire(): Promise<boolean> {
    const prev = this.mutex;
    let unlock!: () => void;
    this.mutex = new Promise<void>((resolve) => {
      unlock = resolve;
    });
    await prev;
    try {
      while (this.slotsInUse() >= this.maxJobs()) {
        await new Promise<void>((resolve) => {
          this.waiters.push(resolve);
        });
      }
      if (this.slotsInUse() >= this.maxJobs()) return false;
      this.pendingLaunches += 1;
      return true;
    } finally {
      unlock();
    }
  }

  releaseReservation(): void {
    if (this.pendingLaunches > 0) this.pendingLaunches -= 1;
    this.notifySlotFreed();
  }

  notifySlotFreed(): void {
    const wake = this.waiters.shift();
    if (wake) wake();
  }

  resetForTests(): void {
    this.pendingLaunches = 0;
    this.waiters.length = 0;
    this.mutex = Promise.resolve();
  }
}