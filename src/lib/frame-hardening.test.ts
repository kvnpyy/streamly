import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import nextConfig from "../../next.config";

const root = path.resolve(__dirname, "../..");

function matches(source: string, pathname: string): boolean {
  const re = new RegExp(
    "^" +
      source
        .replace(/\/:path\*/g, "(?:/.*)?")
        .replace(/\/:path\+/g, "/.+")
        .replace(/\/:slug/g, "/[^/]+") +
      "$"
  );
  return re.test(pathname);
}

async function headersFor(pathname: string): Promise<Map<string, string[]>> {
  const rules = (await nextConfig.headers!()) as Array<{
    source: string;
    headers: Array<{ key: string; value: string }>;
  }>;
  const out = new Map<string, string[]>();
  for (const rule of rules) {
    if (!matches(rule.source, pathname)) continue;
    for (const h of rule.headers) {
      const k = h.key.toLowerCase();
      out.set(k, [...(out.get(k) ?? []), h.value]);
    }
  }
  return out;
}

describe("embed player iframe stays sandboxed", () => {
  const src = fs.readFileSync(
    path.join(root, "src/components/player/PlayerEmbedSurface.tsx"),
    "utf8"
  );
  const sandbox = /sandbox="([^"]*)"/.exec(src)?.[1] ?? "";
  const tokens = sandbox.split(/\s+/).filter(Boolean);

  it("declares a sandbox", () => {
    expect(tokens.length).toBeGreaterThan(0);
  });

  for (const bad of [
    "allow-popups",
    "allow-top-navigation",
    "allow-popups-to-escape-sandbox",
    "allow-top-navigation-by-user-activation",
    "allow-forms",
    "allow-modals",
    "allow-downloads",
  ]) {
    it(`does not grant ${bad}`, () => {
      expect(tokens).not.toContain(bad);
    });
  }

  it("uses only valid sandbox tokens", () => {
    expect(tokens).not.toContain("allow-fullscreen");
    expect(tokens).not.toContain("allow-autoplay");
  });

  it("allows fullscreen and autoplay through the allow attribute", () => {
    const allow = /\sallow="([^"]*)"/.exec(src)?.[1] ?? "";
    expect(allow).toContain("fullscreen");
    expect(allow).toContain("autoplay");
    expect(src).toMatch(/allowFullScreen/);
    expect(src).toMatch(/referrerPolicy="no-referrer"/);
  });
});

describe("other sites cannot frame Streamly", () => {
  const paths = [
    "/",
    "/login",
    "/app",
    "/app/movies",
    "/app/admin",
    "/play",
    "/api/health",
    "/embed-player-test.html",
  ];

  for (const p of paths) {
    it(`${p} sends frame-ancestors 'self' and X-Frame-Options SAMEORIGIN`, async () => {
      const h = await headersFor(p);
      const csp = h.get("content-security-policy") ?? [];
      expect(csp.some((v) => /(^|;)\s*frame-ancestors 'self'\s*(;|$)/.test(v))).toBe(true);
      expect(h.get("x-frame-options") ?? []).toContain("SAMEORIGIN");
    });
  }

  it("keeps the existing noindex headers", async () => {
    expect((await headersFor("/api/health")).get("x-robots-tag")).toContain("noindex, nofollow");
    expect((await headersFor("/app/admin")).get("x-robots-tag")).toContain("noindex, nofollow");
  });
});
