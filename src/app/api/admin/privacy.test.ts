import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { __resetDbCacheForTests } from "@/db";

let signedIn = false;

vi.mock("@/auth", () => ({
  auth: async () =>
    signedIn ? { user: { id: "u1", email: "owner@streamly.test" } } : null,
}));

import { GET as getStreamSources, PUT as putStreamSources } from "@/app/api/admin/stream-sources/route";
import { GET as getStreamGrants } from "@/app/api/admin/stream-sources/grants/route";
import { GET as searchAdminUsers } from "@/app/api/admin/users/search/route";
import { POST as postPlaybackResolve } from "@/app/api/admin/playback/resolve/route";
import { POST as postSharedSourcesResolve } from "@/app/api/playback/sources/resolve/route";
import { GET as getStreamSourcesAccess } from "@/app/api/stream-sources/access/route";
import { GET as getCatalogMetadata } from "@/app/api/catalog/metadata/route";
import robots from "@/app/robots";
import sitemap from "@/app/sitemap";
import nextConfig from "../../../../next.config";

let dbPath = "";

beforeEach(() => {
  __resetDbCacheForTests();
  dbPath = path.join(os.tmpdir(), `streamly-privacy-${Date.now()}-${Math.random()}.db`);
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env.STREAMLY_ADMIN_EMAILS = "owner@streamly.test";
  signedIn = false;
});

afterEach(() => {
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  delete process.env.STREAMLY_ADMIN_EMAILS;
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

const json = (url: string, method: string) =>
  new NextRequest(url, {
    method,
    headers: { origin: "http://localhost", "content-type": "application/json" },
    body: JSON.stringify({ sources: [], kind: "movie", imdbId: "tt0111161" }),
  });

describe("private routes reject requests without a session", () => {
  const cases: Array<[string, () => Promise<Response>]> = [
    ["GET /api/admin/stream-sources", () => getStreamSources()],
    ["PUT /api/admin/stream-sources", () =>
      putStreamSources(json("http://localhost/api/admin/stream-sources", "PUT"))],
    ["POST /api/admin/playback/resolve", () =>
      postPlaybackResolve(json("http://localhost/api/admin/playback/resolve", "POST"))],
    ["GET /api/catalog/metadata", () =>
      getCatalogMetadata(
        new NextRequest("http://localhost/api/catalog/metadata?kind=movie&title=Heat")
      )],
    ["GET /api/stream-sources/access", () => getStreamSourcesAccess()],
    ["POST /api/playback/sources/resolve", () =>
      postSharedSourcesResolve(
        json("http://localhost/api/playback/sources/resolve", "POST")
      )],
    ["GET /api/admin/stream-sources/grants", () =>
      getStreamGrants(
        new NextRequest(
          "http://localhost/api/admin/stream-sources/grants?sourceId=x"
        )
      )],
    ["GET /api/admin/users/search", () =>
      searchAdminUsers(
        new NextRequest("http://localhost/api/admin/users/search?q=ab")
      )],
  ];

  for (const [name, call] of cases) {
    it(`${name} is 401/403 when signed out`, async () => {
      const res = await call();
      expect(res.status).not.toBe(200);
      expect([401, 403]).toContain(res.status);
    });
  }

  it("admin sources refuse a signed-in non-admin", async () => {
    signedIn = true;
    process.env.STREAMLY_ADMIN_EMAILS = "someone-else@streamly.test";
    expect((await getStreamSources()).status).toBe(403);
    expect(
      (await postPlaybackResolve(json("http://localhost/api/admin/playback/resolve", "POST"))).status
    ).toBe(403);
    expect(
      (await getStreamGrants(
        new NextRequest(
          "http://localhost/api/admin/stream-sources/grants?sourceId=x"
        )
      )).status
    ).toBe(403);
    expect(
      (
        await postSharedSourcesResolve(
          json("http://localhost/api/playback/sources/resolve", "POST")
        )
      ).status
    ).toBe(403);
  });

  it("shared access returns canUse false without revealing errors for non-granted users", async () => {
    signedIn = true;
    process.env.STREAMLY_ADMIN_EMAILS = "someone-else@streamly.test";
    const res = await getStreamSourcesAccess();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.canUse).toBe(false);
    expect(body.sourcesMode).toBe(false);
  });
});

describe("crawler controls", () => {
  it("robots.txt disallows /app/, /admin and /api/", async () => {
    const r = await robots();
    const rules = Array.isArray(r.rules) ? r.rules : [r.rules];
    const disallow = rules.flatMap((x) =>
      Array.isArray(x.disallow) ? x.disallow : x.disallow ? [x.disallow] : []
    );
    expect(disallow).toEqual(expect.arrayContaining(["/app/", "/admin", "/api/"]));
  });

  it("sitemap lists no admin, app or api URLs", async () => {
    const entries = await sitemap();
    for (const e of entries) {
      expect(new URL(e.url).pathname).not.toMatch(/^\/(admin|app|api)(\/|$)/);
    }
  });

  it("admin pages and API routes send X-Robots-Tag noindex", async () => {
    const headers = await nextConfig.headers!();
    const noindex = headers
      .filter((h) => h.headers.some((x) => x.key === "X-Robots-Tag" && /noindex/.test(String(x.value))))
      .map((h) => h.source);
    expect(noindex).toEqual(expect.arrayContaining(["/app/admin", "/api/:path*"]));
  });
});
