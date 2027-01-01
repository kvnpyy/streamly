import { readFileSync, readdirSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.join(process.cwd(), "src");

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    const full = path.join(dir, entry);
    if (statSync(full).isDirectory()) {
      if (entry === "node_modules") continue;
      walk(full, out);
    } else if (/\.(ts|tsx)$/.test(entry) && !/\.test\.(ts|tsx)$/.test(entry)) {
      out.push(full);
    }
  }
  return out;
}

function isServerOnlyModule(source: string): boolean {
  return /import\s+"server-only"/.test(source);
}

function storeImportViolations(source: string): string[] {
  const hits: string[] = [];
  const re =
    /import\s+(?:type\s+)?(?:[\s\S]*?\s+from\s+)?["']@\/store\/[^"']+["']/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(source)) !== null) {
    hits.push(m[0]);
  }
  return hits;
}

describe("server modules do not import client stores", () => {
  const serverFiles = walk(root).filter((file) => {
    const source = readFileSync(file, "utf8");
    return isServerOnlyModule(source);
  });

  it("finds server-only modules to scan", () => {
    expect(serverFiles.length).toBeGreaterThan(10);
  });

  for (const file of serverFiles) {
    const rel = path.relative(root, file);
    it(`@${rel} has no @/store imports`, () => {
      const source = readFileSync(file, "utf8");
      expect(storeImportViolations(source)).toEqual([]);
    });
  }
});