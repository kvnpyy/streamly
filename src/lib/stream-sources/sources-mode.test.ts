import { __resetDbCacheForTests, getDb } from "@/db";
import { streamSourceGrants, users } from "@/db/schema";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAdminStreamSources } from "@/lib/stream-sources/store";
import { setSourcesModeForUser } from "@/lib/stream-sources/mode";
import { resolveStreamSourcesAccess } from "@/lib/stream-sources/access-resolve";

let sessionEmail: string | null = null;
let sessionId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () =>
    sessionEmail && sessionId
      ? { user: { id: sessionId, email: sessionEmail } }
      : null,
}));

const ENV = "STREAMLY_ADMIN_EMAILS";
let dbPath = "";

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(os.tmpdir(), `streamly-mode-${Date.now()}.db`);
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env[ENV] = "owner@streamly.test";
  sessionId = "friend";
  sessionEmail = "friend@streamly.test";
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
  await saveAdminStreamSources([
    {
      id: "s1",
      name: "Home",
      enabled: true,
      baseUrl: "https://example.com",
      protocol: "stremio_addon",
      sortOrder: 0,
    },
  ]);
  await getDb().insert(streamSourceGrants).values({
    sourceId: "s1",
    userId: "friend",
    grantedByUserId: "owner",
    grantedAt: new Date(),
  });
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

describe("sources mode", () => {
  it("is on for a granted non-admin with no separate mode choice", async () => {
    const off = await resolveStreamSourcesAccess({
      user: { id: "friend", email: "friend@streamly.test" },
      expires: "",
    });
    expect(off.canUse).toBe(true);
    expect(off.sourcesMode).toBe(true);

    await setSourcesModeForUser({
      userId: "friend",
      enabled: true,
      enabledByUserId: "owner",
    });
    const on = await resolveStreamSourcesAccess({
      user: { id: "friend", email: "friend@streamly.test" },
      expires: "",
    });
    expect(on.sourcesMode).toBe(true);
  });

  it("admin account can enable sources mode without grants", async () => {
    sessionId = "owner";
    sessionEmail = "owner@streamly.test";
    await setSourcesModeForUser({
      userId: "owner",
      enabled: true,
      enabledByUserId: "owner",
    });
    const access = await resolveStreamSourcesAccess({
      user: { id: "owner", email: "owner@streamly.test" },
      expires: "",
    });
    expect(access.sourcesMode).toBe(true);
    expect(access.canUse).toBe(true);
  });
});
describe("grants switch Sources mode", () => {
  it("turns Sources mode on when a non-admin is granted a source", async () => {
    const { grantSourceToUser } = await import("@/lib/stream-sources/grants");
    await getDb().delete(streamSourceGrants);
    await grantSourceToUser({ sourceId: "s1", userId: "friend", grantedByUserId: "owner" });
    const { enableSourcesModeFromGrant } = await import("@/lib/stream-sources/mode");
    await enableSourcesModeFromGrant("friend", "owner");
    const access = await resolveStreamSourcesAccess({
      user: { id: "friend", email: "friend@streamly.test" },
      expires: "",
    });
    expect(access.sourcesMode).toBe(true);
  });

  it("turns Sources mode off when the last grant is revoked", async () => {
    const { revokeSourceFromUser } = await import("@/lib/stream-sources/grants");
    const { disableSourcesModeIfNoGrants, setSourcesModeForUser } = await import("@/lib/stream-sources/mode");
    await setSourcesModeForUser({ userId: "friend", enabled: true, enabledByUserId: "owner" });
    await revokeSourceFromUser("s1", "friend");
    await disableSourcesModeIfNoGrants("friend", "owner");
    const access = await resolveStreamSourcesAccess({
      user: { id: "friend", email: "friend@streamly.test" },
      expires: "",
    });
    expect(access.sourcesMode).toBe(false);
  });

  it("keeps IPTV VOD for a non-granted user", async () => {
    sessionId = "stranger";
    sessionEmail = "stranger@streamly.test";
    await getDb().insert(users).values({
      id: "stranger",
      email: "stranger@streamly.test",
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
    });
    const access = await resolveStreamSourcesAccess({
      user: { id: "stranger", email: "stranger@streamly.test" },
      expires: "",
    });
    expect(access.sourcesMode).toBe(false);
    expect(access.canUse).toBe(false);
  });
});
