#!/usr/bin/env node
/** Spawn a fresh Node process for Next catalog cold HTTP RSS (no vitest parent RSS). */
import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url)) + "/..";
const child = path.join(root, "scripts/next-catalog-cold-http-child.ts");

const out = execFileSync(
  process.execPath,
  [
    "--expose-gc",
    "--require",
    path.join(root, "scripts/patch-server-only.cjs"),
    "--import",
    "tsx",
    child,
  ],
  {
    cwd: root,
    encoding: "utf8",
    env: { ...process.env, TSX_TSCONFIG_PATH: path.join(root, "tsconfig.json") },
    maxBuffer: 4 * 1024 * 1024,
  }
);
process.stdout.write(out);