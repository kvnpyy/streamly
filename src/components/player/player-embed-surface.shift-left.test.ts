import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = readFileSync(
  path.join(process.cwd(), "src/components/player/PlayerEmbedSurface.tsx"),
  "utf8"
);

const bannedSandbox = [
  "allow-popups",
  "allow-popups-to-escape-sandbox",
  "allow-top-navigation",
  "allow-top-navigation-by-user-activation",
  "allow-forms",
];

describe("PlayerEmbedSurface shift-left", () => {
  it("does not call onEmbedStarted from iframe onLoad", () => {
    const onLoadBlock =
      /onLoad=\{\s*\(\)\s*=>\s*\{([\s\S]*?)\}\s*\}/.exec(source)?.[1] ?? "";
    expect(onLoadBlock).not.toContain("onEmbedStarted");
  });

  it("marks embed started only after trusted progress or ended messages", () => {
    expect(source).toContain("isTrustedEmbedMessage");
    expect(source).toMatch(
      /if\s*\(\s*sec\s*!=\s*null\s*\|\|\s*kind\s*===\s*"ended"\s*\)[\s\S]*?onEmbedStarted\?\.\(\)/
    );
    expect(source).toContain("setProgressedSrc(src)");
    expect(source).toContain("armStallTimer");
    expect(source).toContain('data-embed-stall=""');
  });

  it("does not wire top-level open controls", () => {
    expect(source).not.toContain("data-embed-open-player");
    expect(source).not.toContain("data-embed-open-same");
    expect(source).not.toContain("openEmbedTopLevel");
    expect(source).not.toContain("openEmbedSameTab");
  });

  it("keeps the production sandbox free of navigation and popup tokens", () => {
    const sandbox = /sandbox="([^"]*)"/.exec(source)?.[1] ?? "";
    for (const token of bannedSandbox) {
      expect(sandbox.split(/\s+/)).not.toContain(token);
    }
  });
});