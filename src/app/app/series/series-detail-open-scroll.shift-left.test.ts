import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const seriesPage = readFileSync(
  path.join(process.cwd(), "src/app/app/series/[id]/page.tsx"),
  "utf8"
);

describe("series detail open scroll shift-left", () => {
  it("does not auto-scroll the document to resume episode on open", () => {
    expect(seriesPage).not.toMatch(/scrollToIndex=\{/);
    expect(seriesPage).not.toContain("scrollIntoView");
  });
});