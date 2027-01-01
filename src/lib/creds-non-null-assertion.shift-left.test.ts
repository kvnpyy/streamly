import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(process.cwd(), "src");

const ALLOW_CREDS_BANG_SUFFIX = new Set([
  path.join("app", "app", "movies", "[id]", "page.tsx"),
  path.join("app", "app", "series", "[id]", "page.tsx"),
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function relUnderAppOrComponents(file: string): string | null {
  const rel = path.relative(root, file);
  if (rel.startsWith("app" + path.sep) || rel.startsWith("components" + path.sep)) {
    return rel;
  }
  return null;
}

describe("creds! non-null assertions in catalog UI", () => {
  it("bans creds! under src/app and src/components except IPTV numeric title pages", () => {
    const violations: string[] = [];
    for (const file of walk(root)) {
      const rel = relUnderAppOrComponents(file);
      if (!rel) continue;
      if (ALLOW_CREDS_BANG_SUFFIX.has(rel)) continue;
      const source = readFileSync(file, "utf8");
      if (/creds!/.test(source)) {
        violations.push(rel);
      }
    }
    expect(violations).toEqual([]);
  });
});