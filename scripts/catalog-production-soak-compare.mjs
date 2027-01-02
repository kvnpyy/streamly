#!/usr/bin/env node
/**
 * Runs catalog-production-memory-soak.mjs on PR cwd and on detached main worktree.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const repoRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function arg(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`--${name}=`));
  return hit ? hit.split("=").slice(1).join("=") : fallback;
}

const users = arg("users", "16");
const rounds = arg("rounds", "6");
const vodStreams = arg("vodStreams", "12000");
const liveStreams = arg("liveStreams", "12000");
const seriesStreams = arg("seriesStreams", "3000");

function runSoak(cwd, label) {
  const sha = execFileSync("git", ["rev-parse", "HEAD"], {
    cwd,
    encoding: "utf8",
  }).trim();
  const scriptSrc = path.join(repoRoot, "scripts/catalog-production-memory-soak.mjs");
  const scriptDst = path.join(cwd, "scripts/catalog-production-memory-soak.mjs");
  fs.mkdirSync(path.dirname(scriptDst), { recursive: true });
  fs.copyFileSync(scriptSrc, scriptDst);
  const out = execFileSync(
    process.execPath,
    [
      "--expose-gc",
      "--require",
      path.join(repoRoot, "scripts/patch-server-only.cjs"),
      "--import",
      "tsx",
      scriptDst,
      `--users=${users}`,
      `--rounds=${rounds}`,
      `--vodStreams=${vodStreams}`,
      `--liveStreams=${liveStreams}`,
      `--seriesStreams=${seriesStreams}`,
      `--label=${label}`,
    ],
    {
      cwd,
      env: { ...process.env, SOAK_GIT_SHA: sha },
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
    }
  );
  return JSON.parse(out);
}

const pr = runSoak(repoRoot, "pr");
const worktree = path.join(os.tmpdir(), `streamly-main-soak-${process.pid}`);
execFileSync("git", ["worktree", "add", "--detach", worktree, "main"], {
  cwd: repoRoot,
  stdio: "inherit",
});
let main;
try {
  execFileSync("npm", ["ci", "--ignore-scripts"], {
    cwd: worktree,
    stdio: "inherit",
  });
  main = runSoak(worktree, "main");
} finally {
  execFileSync("git", ["worktree", "remove", "--force", worktree], {
    cwd: repoRoot,
    stdio: "inherit",
  });
}

function table(samples) {
  return samples
    .map((s) => {
      const cacheCol = `${s.vodCacheEntries ?? "?"}|${s.seriesCacheEntries ?? "?"}|${s.liveCacheEntries ?? "?"}`;
      return `| ${s.round} | ${s.rssDeltaMb} | ${s.heapDeltaMb} | ${cacheCol} |`;
    })
    .join("\n");
}

console.log(
  JSON.stringify(
    { users, rounds, vodStreams, liveStreams, seriesStreams, pr, main },
    null,
    2
  )
);
console.log(
  "\n| round | RSS Δ MB | heap Δ MB | vod|series|live cache |"
);
console.log("|:--|--:|--:|--:|");
console.log("**PR**");
console.log(table(pr.samples));
console.log("\n**main**");
console.log(table(main.samples));