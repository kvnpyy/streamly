import { __resetDbCacheForTests, getDb } from "@/db";
import { tvPairCodes, users } from "@/db/schema";
import { encodePairPayload, PAIR_TTL_MS } from "@/lib/auth-pairing";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/auth-stream-session-cookie", () => ({
  attachStreamSessionCookie: vi.fn(async () => {}),
}));
vi.mock("@/lib/auth-session-cookie", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/auth-session-cookie")>();
  return {
    ...actual,
    attachSessionCookie: vi.fn(),
  };
});

import { attachStreamSessionCookie } from "@/lib/auth-stream-session-cookie";
import { POST } from "./redeem/route";

let dbPath = "";

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(
    os.tmpdir(),
    `streamly-pair-redeem-${Date.now()}-${Math.random()}.db`
  );
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env.STREAMLY_ADMIN_EMAILS = "owner@streamly.test";
  await getDb().insert(users).values({
    id: "owner-id",
    email: "owner@streamly.test",
    emailVerifiedAt: new Date(),
    createdAt: new Date(),
  });
  const pin = "123456";
  const payload = encodePairPayload({
    creds: { server: "http://panel.test", username: "u", password: "p" },
    streamUserId: "owner-id",
  });
  await getDb().insert(tvPairCodes).values({
    pin,
    payload,
    expiresAt: new Date(Date.now() + PAIR_TTL_MS),
    createdAt: new Date(),
  });
  redeemTestPin = pin;
});

let redeemTestPin = "";

afterEach(() => {
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  delete process.env.STREAMLY_ADMIN_EMAILS;
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
  vi.mocked(attachStreamSessionCookie).mockClear();
});

describe("pair redeem admin guard", () => {
  it("does not mint NextAuth session cookies for admin allowlist accounts", async () => {
    const res = await POST(
      new NextRequest("http://localhost/api/auth/pair/redeem", {
        method: "POST",
        body: JSON.stringify({ pin: redeemTestPin }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.streamLinked).toBe(false);
    expect(attachStreamSessionCookie).not.toHaveBeenCalled();
  });
});