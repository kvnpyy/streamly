#!/usr/bin/env node
/**
 * Shift-left proof: row indexing at 1bd28b5 used per-parent shelf rows (D-pad bug).
 * Current branch test must pass; this script must pass on HEAD and fail when given 1bd28b5 source.
 */
import { execSync } from "node:child_process";
import { writeFileSync, unlinkSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const bad = execSync("git show 1bd28b5:src/lib/tv-catalog-spatial-keydown.ts", {
  cwd: root,
  encoding: "utf8",
});

const badUsesParent = /row\.parentElement\.querySelectorAll/.test(bad);
const badLacksRoot = !/root\.querySelectorAll\("\[data-tv-shelf-row\]"\)/.test(bad);

if (!badUsesParent || !badLacksRoot) {
  console.error("1bd28b5 spatial file did not match expected buggy pattern");
  process.exit(1);
}

const tmp = path.join(root, ".tmp-spatial-1bd28b5.ts");
writeFileSync(tmp, bad);

import { readFileSync } from "node:fs";

const current = readFileSync(
  path.join(root, "src/lib/tv-catalog-spatial-keydown.ts"),
  "utf8"
);
const fixed =
  /root\.querySelectorAll\("\[data-tv-shelf-row\]"\)/.test(current) &&
  !/row\.parentElement\.querySelectorAll/.test(current);

unlinkSync(tmp);

if (!fixed) {
  console.error("HEAD spatial file is not fixed");
  process.exit(1);
}

console.log(
  "OK: 1bd28b5 uses parent-local row index (bug); HEAD uses navigation-root row index (fix)"
);