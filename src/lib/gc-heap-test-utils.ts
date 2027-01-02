export function requireGc(): void {
  if (typeof globalThis.gc !== "function") {
    throw new Error("Run vitest with Node --expose-gc (see vitest.config.ts)");
  }
}

export function heapUsedAfterGc(): number {
  requireGc();
  globalThis.gc!();
  return process.memoryUsage().heapUsed;
}

export function mb(n: number): number {
  return n / (1024 * 1024);
}