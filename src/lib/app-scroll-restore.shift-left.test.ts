import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const shell = readFileSync(
  path.join(process.cwd(), "src/components/AppScrollRestore.tsx"),
  "utf8"
);
const boot = readFileSync(
  path.join(process.cwd(), "src/lib/app-scroll-restore-boot.ts"),
  "utf8"
);

describe("app scroll restore without React effect hooks", () => {
  it("boots from a ref callback and implements restore in a module", () => {
    expect(shell).toContain("bootAppScrollRestore");
    expect(shell).not.toContain("useLayoutEffect");
    expect(shell).not.toContain("useEffect");
    expect(boot).toContain("bootAppScrollRestore");
    expect(boot).toContain("streamly:scroll-map:v2");
    expect(boot).toContain("usePlayer.subscribe");
  });
});