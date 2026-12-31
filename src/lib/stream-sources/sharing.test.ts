import { __resetDbCacheForTests, getDb } from "@/db";
import { streamSourceGrants, users } from "@/db/schema";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAdminStreamSources } from "@/lib/stream-sources/store";
import { eq } from "drizzle-orm";
import type { AdminStreamSource } from "@/lib/stream-sources/types";

let sessionEmail: string | null = null;
let sessionId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () =>
    sessionEmail && sessionId
      ? { user: { id: sessionId, email: sessionEmail } }
      : null,
}));

const resolveMock = vi.fn();

vi.mock("@/lib/stream-sources/resolver", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/lib/stream-sources/resolver")>();
  return {
    ...mod,
    resolveCatalogStreamsParallel: (...args: unknown[]) => resolveMock(...args),
  };
});

import { GET as getAccess } from "@/app/api/stream-sources/access/route";
import { POST as postSharedResolve } from "@/app/api/playback/sources/resolve/route";
import { listResolvableSourcesForSession } from "@/lib/stream-sources/resolve-for-session";

const ENV = "STREAMLY_ADMIN_EMAILS";
let dbPath = "";

const SOURCES: AdminStreamSource[] = [
  {
    id: "s1",
    name: "Home",
    enabled: true,
    baseUrl: "https://secret-addon.example",
    protocol: "stremio_addon",
    sortOrder: 0,
  },
  {
    id: "s2",
    name: "Lab",
    enabled: true,
    baseUrl: "https://other-secret.example",
    protocol: "stremio_addon",
    sortOrder: 1,
  },
];

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(
    os.tmpdir(),
    `streamly-sharing-${Date.now()}-${Math.random()}.db`
  );
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env[ENV] = "owner@streamly.test";
  sessionId = "owner";
  sessionEmail = "owner@streamly.test";
  resolveMock.mockReset();
  resolveMock.mockResolvedValue([
    {
      url: "https://cdn.example/movie.mp4",
      sourceId: "s1",
      sourceName: "Home",
      qualityScore: 100,
      latencyMs: 10,
    },
  ]);

  await getDb()
    .insert(users)
    .values([
      {
        id: "owner",
        email: "owner@streamly.test",
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
      },
      {
        id: "friend",
        email: "friend@streamly.test",
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
      },
    ]);
  await saveAdminStreamSources(SOURCES);
});

afterEach(() => {
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  delete process.env[ENV];
  sessionEmail = null;
  sessionId = null;
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe("stream source sharing", () => {
  it("granted user access check is true; stranger is false", async () => {
    await getDb().insert(streamSourceGrants).values({
      sourceId: "s1",
      userId: "friend",
      grantedByUserId: "owner",
      grantedAt: new Date(),
    });

    sessionId = "friend";
    sessionEmail = "friend@streamly.test";
    const ok = await getAccess();
    expect(ok.status).toBe(200);
    const okBody = await ok.json();
    expect(okBody.canUse).toBe(true);
    expect(okBody.grantedSources).toBeDefined();

    sessionId = "stranger";
    sessionEmail = "stranger@streamly.test";
    await getDb().insert(users).values({
      id: "stranger",
      email: "stranger@streamly.test",
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
    });
    const no = await getAccess();
    const noBody = await no.json();
    expect(noBody.canUse).toBe(false);
    expect(noBody.sourcesMode).toBe(false);
  });

  it("non-granted user gets 403 on shared resolve", async () => {
    sessionId = "friend";
    sessionEmail = "friend@streamly.test";
    const res = await postSharedResolve(
      new NextRequest("http://localhost/api/playback/sources/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "movie", imdbId: "tt0111161" }),
      })
    );
    expect(res.status).toBe(403);
  });

  it("granted user resolve omits source config and proxies playback url", async () => {
    await getDb().insert(streamSourceGrants).values({
      sourceId: "s1",
      userId: "friend",
      grantedByUserId: "owner",
      grantedAt: new Date(),
    });
    sessionId = "friend";
    sessionEmail = "friend@streamly.test";

    const res = await postSharedResolve(
      new NextRequest("http://localhost/api/playback/sources/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "movie", imdbId: "tt0111161" }),
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("secret-addon.example");
    expect(raw).not.toContain("other-secret.example");
    expect(raw).not.toContain('"sourceId"');
    expect(body.streams[0]?.url).toMatch(/^\/api\/stream\?/);
    expect(resolveMock).toHaveBeenCalledTimes(1);
    const passedSources = resolveMock.mock.calls[0]?.[0] as AdminStreamSource[];
    expect(passedSources.map((s) => s.id)).toEqual(["s1"]);
  });

  it("revoking access yields 403 on resolve immediately", async () => {
    await getDb().insert(streamSourceGrants).values({
      sourceId: "s1",
      userId: "friend",
      grantedByUserId: "owner",
      grantedAt: new Date(),
    });
    sessionId = "friend";
    sessionEmail = "friend@streamly.test";
    expect(
      (
        await postSharedResolve(
          new NextRequest("http://localhost/api/playback/sources/resolve", {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify({ kind: "movie", imdbId: "tt0111161" }),
          })
        )
      ).status
    ).toBe(200);

    await getDb()
      .delete(streamSourceGrants)
      .where(eq(streamSourceGrants.sourceId, "s1"));

    const blocked = await postSharedResolve(
      new NextRequest("http://localhost/api/playback/sources/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "movie", imdbId: "tt0111161" }),
      })
    );
    expect(blocked.status).toBe(403);
  });

  it("filters resolvable sources by grant", async () => {
    await getDb().insert(streamSourceGrants).values({
      sourceId: "s2",
      userId: "friend",
      grantedByUserId: "owner",
      grantedAt: new Date(),
    });
    sessionId = "friend";
    sessionEmail = "friend@streamly.test";
    const sources = await listResolvableSourcesForSession({
      user: { id: "friend", email: "friend@streamly.test" },
      expires: "",
    });
    expect(sources.map((s) => s.id)).toEqual(["s2"]);
  });
});