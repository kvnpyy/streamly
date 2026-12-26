import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { assertSameOriginMutation } from "@/lib/same-origin-mutation";

const ENV_SITE = "NEXT_PUBLIC_SITE_URL";

describe("assertSameOriginMutation", () => {
  beforeEach(() => {
    process.env[ENV_SITE] = "https://iptvwebplayer.org";
    vi.stubEnv("NODE_ENV", "production");
  });

  afterEach(() => {
    delete process.env[ENV_SITE];
    vi.unstubAllEnvs();
  });

  it("allows GET without origin", () => {
    expect(assertSameOriginMutation({ method: "GET", headers: mkHeaders() }).ok).toBe(
      true
    );
  });

  it("rejects POST without origin in production", () => {
    expect(assertSameOriginMutation({ method: "POST", headers: mkHeaders() }).ok).toBe(
      false
    );
  });

  it("allows POST from canonical origin", () => {
    const r = assertSameOriginMutation({
      method: "POST",
      headers: mkHeaders({ origin: "https://iptvwebplayer.org" }),
    });
    expect(r.ok).toBe(true);
  });

  it("rejects POST from foreign origin", () => {
    const r = assertSameOriginMutation({
      method: "POST",
      headers: mkHeaders({ origin: "https://evil.example" }),
    });
    expect(r.ok).toBe(false);
  });
});

function mkHeaders(opts?: { origin?: string; referer?: string }) {
  return {
    get(name: string) {
      if (name === "origin") return opts?.origin ?? null;
      if (name === "referer") return opts?.referer ?? null;
      return null;
    },
  };
}