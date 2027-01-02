import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(__dirname, "../..");

describe("PlayerEmbedSurface shift-left", () => {
  const source = fs.readFileSync(
    path.join(root, "components/player/PlayerEmbedSurface.tsx"),
    "utf8"
  );

  it("does not add useEffect hooks", () => {
    expect((source.match(/useEffect\(/g) ?? []).length).toBe(0);
  });
});