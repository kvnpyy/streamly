import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const globalsCss = readFileSync(
  path.join(process.cwd(), "src/app/globals.css"),
  "utf8"
);
const shell = readFileSync(
  path.join(process.cwd(), "src/components/AppShell.tsx"),
  "utf8"
);

describe("app shell document scroll shift-left", () => {
  it("defines top bar height and scroll-padding for anchors", () => {
    expect(globalsCss).toContain("--app-topbar-height: 61px");
    expect(globalsCss).toContain("--app-topbar-height: 65px");
    expect(globalsCss).toContain("scroll-padding-top");
  });

  it("does not trap scroll in an inner overflow region", () => {
    expect(shell).not.toContain("data-app-scroll-region");
    expect(shell).toContain("data-app-main-content");
    expect(shell).not.toContain("<TopBar pinned");
  });
});