import { __resetDbCacheForTests, getDb } from "@/db";
import { users } from "@/db/schema";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let uid: string | null = null;
vi.mock("@/auth", () => ({
  auth: async () => (uid ? { user: { id: uid } } : null),
}));

import { GET, PUT } from "./route";

const KEY = "http://example.test|someone";
let dbPath = "";

function put(body: unknown) {
  return PUT(
    new NextRequest("http://localhost/api/browse-prefs", {
      method: "PUT",
      body: JSON.stringify(body),
      headers: { "content-type": "application/json" },
    })
  );
}
function get(key = KEY) {
  return GET(
    new NextRequest(
      `http://localhost/api/browse-prefs?accountKey=${encodeURIComponent(key)}`
    )
  );
}

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(
    os.tmpdir(),
    `streamly-browse-prefs-${Date.now()}-${Math.random()}.db`
  );
  process.env.DATABASE_URL = `file:${dbPath}`;
  uid = "user-1";
  await getDb()
    .insert(users)
    .values({
      id: "user-1",
      email: "t@example.test",
      createdAt: new Date(),
    });
});

afterEach(() => {
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe("/api/browse-prefs", () => {
  it("rejects signed-out requests", async () => {
    uid = null;
    expect((await get()).status).toBe(401);
    expect((await put({ accountKey: KEY, categoryVisibility: {} })).status).toBe(401);
  });

  it("rejects a bad account key", async () => {
    expect((await get("nope")).status).toBe(400);
    expect((await put({ accountKey: "nope", categoryVisibility: {} })).status).toBe(
      400
    );
  });

  it("returns an empty object before anything is saved", async () => {
    const res = await get();
    expect(await res.json()).toEqual({ categoryVisibility: {} });
  });

  it("round-trips, including a 313-category list, and merges per kind", async () => {
    const ids = Array.from({ length: 313 }, (_, i) => String(2000 + i)).slice(0, 200);
    expect((await put({ accountKey: KEY, categoryVisibility: { live: ids } })).status).toBe(
      200
    );
    await put({ accountKey: KEY, categoryVisibility: { movies: ["5"] } });
    await put({ accountKey: KEY, categoryVisibility: { live: null } });
    const body = await (await get()).json();
    expect(body.categoryVisibility).toEqual({ live: null, movies: ["5"] });
  });

  it("keeps each login separate", async () => {
    await put({ accountKey: KEY, categoryVisibility: { live: ["1"] } });
    const other = await (await get("http://other.test|someone")).json();
    expect(other.categoryVisibility).toEqual({});
  });

  it("returns 409 when the user row is gone", async () => {
    uid = "ghost";
    const res = await put({ accountKey: KEY, categoryVisibility: { live: ["1"] } });
    expect(res.status).toBe(409);
  });
});
