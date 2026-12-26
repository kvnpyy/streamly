import { __resetDbCacheForTests, getDb } from "@/db";
import { users } from "@/db/schema";
import { resolveStreamlyAdminFromDb } from "@/lib/streamly-admin-resolve";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";

const ENV = "STREAMLY_ADMIN_EMAILS";
let dbPath = "";

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(
    os.tmpdir(),
    `streamly-admin-sec-${Date.now()}-${Math.random()}.db`
  );
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env[ENV] = "owner@streamly.test";
});

afterEach(() => {
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  delete process.env[ENV];
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe("resolveStreamlyAdminFromDb", () => {
  it("denies allowlisted owner when email is not verified", async () => {
    await getDb().insert(users).values({
      id: "u1",
      email: "owner@streamly.test",
      createdAt: new Date(),
      emailVerifiedAt: null,
    });
    const admin = await resolveStreamlyAdminFromDb({
      user: { id: "u1", email: "owner@streamly.test" },
      expires: "",
    });
    expect(admin).toBeNull();
  });

  it("allows verified allowlisted owner", async () => {
    await getDb().insert(users).values({
      id: "u1",
      email: "owner@streamly.test",
      createdAt: new Date(),
      emailVerifiedAt: new Date(),
    });
    const admin = await resolveStreamlyAdminFromDb({
      user: { id: "u1", email: "owner@streamly.test" },
      expires: "",
    });
    expect(admin?.userId).toBe("u1");
  });

  it("rejects JWT email claim that does not match database email", async () => {
    await getDb().insert(users).values({
      id: "u1",
      email: "owner@streamly.test",
      createdAt: new Date(),
      emailVerifiedAt: new Date(),
    });
    const admin = await resolveStreamlyAdminFromDb({
      user: { id: "u1", email: "attacker@evil.test" },
      expires: "",
    });
    expect(admin).toBeNull();
  });
});