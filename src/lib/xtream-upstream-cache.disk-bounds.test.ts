import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

const MAX_ENTRIES = 96;

describe("xtream upstream cache disk bounds", () => {
  let cacheDir: string;

  afterEach(() => {
    if (cacheDir) {
      fs.rmSync(cacheDir, { recursive: true, force: true });
      cacheDir = "";
    }
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("does not leave upstream-bodies files when logins exceed the heap cap", async () => {
    cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-upstream-cap-"));
    vi.stubEnv("XTREAM_CACHE_DIR", cacheDir);
    const bodiesDir = path.join(cacheDir, "upstream-bodies");
    fs.mkdirSync(bodiesDir, { recursive: true });
    for (let i = 0; i < 140; i++) {
      fs.writeFileSync(
        path.join(bodiesDir, `deadbeef${i}.body`),
        '{"legacy":true}',
        "utf8"
      );
    }

    const mod = await import("@/lib/xtream-upstream-cache");
    mod.clearXtreamUpstreamCache();

    const catalogBody = JSON.stringify({
      streams: Array.from({ length: 200 }, (_, i) => ({
        stream_id: i + 1,
        name: `Title ${i}`,
        category_id: "1",
      })),
    });

    for (let i = 0; i < 120; i++) {
      const creds = {
        server: `http://provider-${i}.example`,
        username: `user_${i}`,
        password: `pass-${i}`,
      };
      const key = mod.xtreamUpstreamCacheKey(creds, {
        action: "get_vod_streams",
      });
      mod.setXtreamUpstreamCached(
        key,
        catalogBody,
        "get_vod_streams",
        1_000_000 + i
      );
    }

    expect(mod.xtreamUpstreamCacheSizeForTests()).toBeLessThanOrEqual(
      MAX_ENTRIES
    );
    expect(mod.upstreamBodyDiskFileCountForTests()).toBe(0);

    const keyHash = mod.xtreamUpstreamCacheKey(
      { server: "http://x.example", username: "u", password: "p" },
      { action: "get_vod_streams" }
    );
    expect(keyHash).toMatch(/^[a-f0-9]{64}$/);
    expect(path.join(bodiesDir, `${keyHash}.body`)).not.toContain("password");
  });
});