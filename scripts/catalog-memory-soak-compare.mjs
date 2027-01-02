#!/usr/bin/env node
/**
 * Runs catalog-memory-soak.mjs on PR branch and on main; prints both series side by side.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const users = process.argv.includes("--users=24")
  ? 24
  : Number(process.argv.find((a) => a.startsWith("--users="))?.split("=")[1]) || 16;
const rounds =
  Number(process.argv.find((a) => a.startsWith("--rounds="))?.split("=")[1]) || 6;

function runSoak(cwd, label) {
  const sha = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd,
    encoding: "utf8",
  }).trim();
  const scriptInCwd = path.join(cwd, "scripts/catalog-memory-soak.mjs");
  if (!fs.existsSync(scriptInCwd)) {
    fs.mkdirSync(path.dirname(scriptInCwd), { recursive: true });
    fs.copyFileSync(
      path.join(repoRoot, "scripts/catalog-memory-soak.mjs"),
      scriptInCwd
    );
  }
  const script = scriptInCwd;
  const lines = execFileSync(
    process.execPath,
    [
      "--expose-gc",
      "--import",
      "tsx",
      script,
      `--users=${users}`,
      `--rounds=${rounds}`,
    ],
    {
      cwd,
      env: {
        ...process.env,
        SOAK_BRANCH_LABEL: label,
        SOAK_GIT_SHA: sha,
      },
      encoding: "utf8",
    }
  );
  return JSON.parse(lines);
}

const pr = runSoak(repoRoot, "pr");

const worktree = path.join(os.tmpdir(), `streamly-soak-main-${process.pid}`);
execFileSync("git", ["worktree", "add", "--detach", worktree, "main"], {
  cwd: repoRoot,
  stdio: "inherit",
});
let main;
try {
  execFileSync("npm", ["ci", "--ignore-scripts"], { cwd: worktree, stdio: "inherit" });
  main = runSoak(worktree, "main");
} finally {
  execFileSync("git", ["worktree", "remove", "--force", worktree], {
    cwd: repoRoot,
    stdio: "inherit",
  });
}

function table(samples) {
  return samples
    .map(
      (s) =>
        `| ${s.round} | ${s.rssDeltaMb} | ${s.heapDeltaMb} | ${s.cacheEntries} |`
    )
    .join("\n");
}

const report = {
  users,
  rounds,
  pr: { sha: pr.gitSha, samples: pr.samples },
  main: { sha: main.gitSha, samples: main.samples },
};

console.log("\n## Soak comparison\n");
console.log(`Users: ${users}, rounds: ${rounds}, rows/catalog: 1200\n`);
console.log("### PR (" + pr.gitSha.slice(0, 12) + ")\n");
console.log("| round | RSS Δ MB | heap Δ MB | cache entries |");
console.log("|------:|---------:|----------:|--------------:|");
console.log(table(pr.samples));
console.log("\n### main (" + main.gitSha.slice(0, 12) + ")\n");
console.log("| round | RSS Δ MB | heap Δ MB | cache entries |");
console.log("|------:|---------:|----------:|--------------:|");
console.log(table(main.samples));
console.log("\n```json");
console.log(JSON.stringify(report, null, 2));
console.log("```");