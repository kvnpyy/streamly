import { spawnSync } from "node:child_process";

const POSIX_FADV_DONTNEED = 4;

/**
 * Hint the kernel to drop a file from the page cache after a one-shot read/write.
 * Uses Python stdlib on Linux (no native Node addon). No-op elsewhere or on failure.
 */
export function posixAdviseDontNeed(filePath: string): void {
  if (process.platform !== "linux" || !filePath) return;
  const script = [
    "import os, fcntl, sys",
    "path = sys.argv[1]",
    "fd = os.open(path, os.O_RDONLY)",
    "try:",
    `  fcntl.posix_fadvise(fd, 0, 0, ${POSIX_FADV_DONTNEED})`,
    "finally:",
    "  os.close(fd)",
  ].join("\n");
  try {
    spawnSync("python3", ["-c", script, filePath], {
      stdio: "ignore",
      timeout: 5_000,
    });
  } catch {
    /* best effort */
  }
}