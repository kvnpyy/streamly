#!/usr/bin/env node
/**
 * Capture docs/ui-audit-screenshots/before from origin/main using the current harness.
 */
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { cp, mkdir, rm } from "node:fs/promises";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const worktree = path.join("/tmp", "streamly-ui-audit-main");
const PORT = Number(process.env.UI_AUDIT_BEFORE_PORT ?? 3016);

function run(cmd, args, cwd, env = {}) {
  return new Promise((resolve, reject) => {
    const child = spawn(cmd, args, {
      cwd,
      stdio: "inherit",
      env: { ...process.env, ...env },
    });
    child.on("error", reject);
    child.on("exit", (code) =>
      code === 0 ? resolve() : reject(new Error(`${cmd} exited ${code}`))
    );
  });
}

async function main() {
  await rm(worktree, { recursive: true, force: true }).catch(() => undefined);
  await run("git", ["worktree", "add", worktree, "origin/main"], root);
  const sync = [
    "scripts/ui-audit-screenshots.mjs",
    "scripts/ui-audit-assertions.mjs",
    "scripts/ui-audit-fixtures.mjs",
    "public/audit-fixtures",
  ];
  for (const rel of sync) {
    await cp(path.join(root, rel), path.join(worktree, rel), { recursive: true });
  }
  await run("npm", ["ci"], worktree);
  await run("npm", ["run", "build"], worktree);
  try {
    await run("fuser", ["-k", `${PORT}/tcp`], worktree);
  } catch {
    /* ok */
  }
  await new Promise((r) => setTimeout(r, 600));
  const server = spawn("npm", ["run", "start"], {
    cwd: worktree,
    stdio: ["ignore", "pipe", "inherit"],
    env: { ...process.env, PORT: String(PORT) },
  });
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("server timeout")), 120_000);
    server.stdout?.on("data", (chunk) => {
      if (/ready/i.test(String(chunk))) {
        clearTimeout(t);
        resolve();
      }
    });
    server.on("exit", (c) => {
      if (c !== 0) reject(new Error(`start exited ${c}`));
    });
  });
  await mkdir(path.join(worktree, "docs", "ui-audit-screenshots", "before"), {
    recursive: true,
  });
  await run(
    process.execPath,
    [path.join(worktree, "scripts/ui-audit-screenshots.mjs"), "--phase", "before"],
    worktree,
    {
      P0_TEST_BASE_URL: `http://127.0.0.1:${PORT}`,
      UI_AUDIT_SKIP_ASSERTIONS: "1",
    }
  );
  server.kill("SIGTERM");
  await cp(
    path.join(worktree, "docs", "ui-audit-screenshots", "before"),
    path.join(root, "docs", "ui-audit-screenshots", "before"),
    { recursive: true }
  );
  await run("git", ["worktree", "remove", worktree, "--force"], root);
  console.log("Wrote before screenshots to docs/ui-audit-screenshots/before");
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});