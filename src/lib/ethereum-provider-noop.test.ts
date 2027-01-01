import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const noopBoot = readFileSync(
  path.join(process.cwd(), "public/ethereum-provider-noop.js"),
  "utf8"
);

describe("ethereum-provider-noop", () => {
  it("exposes EventEmitter-shaped methods including emit", () => {
    expect(noopBoot).toContain('ensureMethod(provider, "emit"');
    expect(noopBoot).toContain('ensureMethod(provider, "on"');
    expect(noopBoot).toContain('ensureMethod(provider, "once"');
    expect(noopBoot).toContain("emit: noop");
  });

  it("patches an incomplete window.ethereum instead of bailing out", () => {
    expect(noopBoot).toContain("if (window.ethereum)");
    expect(noopBoot).toContain("ensureEmitterMethods(window.ethereum)");
  });
});
