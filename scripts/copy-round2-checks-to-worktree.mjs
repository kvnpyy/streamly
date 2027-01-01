#!/usr/bin/env node
import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.join(__dirname, "..");
const target =
  process.env.ROUND2_BEFORE_WORKTREE ??
  path.join(path.dirname(root), "streamly-round2-before");

const copies = [
  "scripts/round2-checks-before.mjs",
  "scripts/round2-search-results.mjs",
  "scripts/round2-genre-distinct.mjs",
  "scripts/round2-home-sections.mjs",
  "scripts/round2-admin-console.mjs",
  "scripts/round2-cls.mjs",
  "scripts/round2-mock-routes.mjs",
  "scripts/ui-audit-tv-navigation.mjs",
  "scripts/ui-audit-fixtures.mjs",
  "src/app/app/search/search-catalog-total.shift-left.test.ts",
  "src/lib/stream-sources/catalog-genre-shelf-path.test.ts",
  "src/lib/catalog-episode-airdate.shift-left.test.ts",
  "src/app/api/admin/me/admin-nonadmin.shift-left.test.ts",
  "src/components/sources/CatalogSimilarImdbShelf.test.tsx",
  "vitest.config.ts",
];

for (const rel of copies) {
  const src = path.join(root, rel);
  const dst = path.join(target, rel);
  mkdirSync(path.dirname(dst), { recursive: true });
  copyFileSync(src, dst);
}

const pkgPath = path.join(target, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.scripts = pkg.scripts ?? {};
pkg.scripts["test:round2-checks"] = "node scripts/round2-checks-before.mjs";
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

console.log(`Copied ${copies.length} files to ${target}`);