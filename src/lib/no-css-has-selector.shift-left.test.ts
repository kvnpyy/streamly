import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const SRC_ROOT = path.join(process.cwd(), "src");
const SCAN_EXT = new Set([".css", ".tsx", ".ts", ".jsx", ".js"]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const full = path.join(dir, name);
    const st = statSync(full);
    if (st.isDirectory()) {
      if (name === "node_modules") continue;
      walk(full, out);
      continue;
    }
    const ext = path.extname(name);
    if (!SCAN_EXT.has(ext)) continue;
    if (/\.(test|shift-left)\.(ts|tsx|js|jsx)$/.test(name)) continue;
    out.push(full);
  }
  return out;
}

describe("TV browser CSS compatibility (shift-left)", () => {
  it("does not use :has() in src styles or classNames", () => {
    const hits: string[] = [];
    for (const file of walk(SRC_ROOT)) {
      const text = readFileSync(file, "utf8");
      if (!text.includes(":has(")) continue;
      const rel = path.relative(process.cwd(), file);
      for (const line of text.split("\n")) {
        if (line.includes(":has(")) {
          hits.push(`${rel}: ${line.trim()}`);
        }
      }
    }
    expect(hits).toEqual([]);
  });
});