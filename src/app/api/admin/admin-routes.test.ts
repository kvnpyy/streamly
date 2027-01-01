import { __resetDbCacheForTests, getDb } from "@/db";
import { users } from "@/db/schema";
import { eq } from "drizzle-orm";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

let sessionEmail: string | null = null;
let sessionId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () =>
    sessionEmail && sessionId ?
      { user: { id: sessionId, email: sessionEmail } }
    : null,
}));

import { GET as getMe } from "./me/route";
import { GET as getStats } from "./stats/route";
import { PUT as putAnnouncement } from "./announcement/route";
import { PUT as putCta } from "./expired-cta/route";
import { GET as getPublic } from "../site/public-config/route";
import { GET as getExpiredCta } from "./expired-cta/route";
import { GET as getStreamSources, PUT as putStreamSources } from "./stream-sources/route";
import { POST as postPlaybackResolve } from "./playback/resolve/route";
import {
  buildAdminExpiredCtaPutBody,
  type AdminExpiredCtaPutPayload,
} from "@/lib/admin-expired-cta-put-body";
import {
  EXPIRED_CTA_DEFAULT_BUTTON_LABEL,
  EXPIRED_CTA_DEFAULT_HEADLINE,
} from "@/lib/expired-cta-admin-defaults";

const ENV = "STREAMLY_ADMIN_EMAILS";
let dbPath = "";

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(
    os.tmpdir(),
    `streamly-admin-api-${Date.now()}-${Math.random()}.db`
  );
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env[ENV] = "owner@streamly.test";
  sessionId = "u1";
  sessionEmail = "owner@streamly.test";
  await getDb()
    .insert(users)
    .values({
      id: "u1",
      email: "owner@streamly.test",
      emailVerifiedAt: new Date(),
      createdAt: new Date(),
    });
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

describe("admin API authorization", () => {
  it("blocks unauthenticated /api/admin/me", async () => {
    sessionEmail = null;
    sessionId = null;
    expect((await getMe()).status).toBe(401);
  });

  it("returns admin false for non-admin on /api/admin/me", async () => {
    sessionEmail = "stranger@example.com";
    const res = await getMe();
    expect(res.status).toBe(200);
    const body = (await res.json()) as { admin?: boolean };
    expect(body.admin).toBe(false);
  });

  it("allows owner on /api/admin/me", async () => {
    expect((await getMe()).status).toBe(200);
  });

  it("forbids non-admin on stats", async () => {
    sessionEmail = "stranger@example.com";
    expect((await getStats()).status).toBe(403);
  });

  it("forbids unverified allowlisted owner", async () => {
    await getDb()
      .update(users)
      .set({ emailVerifiedAt: null })
      .where(eq(users.id, "u1"));
    expect((await getStats()).status).toBe(403);
  });

  it("sets no-store cache headers on admin stats", async () => {
    const res = await getStats();
    expect(res.headers.get("cache-control")).toMatch(/no-store/i);
  });

  it("allows owner stats", async () => {
    const res = await getStats();
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.users).toBeDefined();
  });

  it("forbids non-admin on stream sources", async () => {
    sessionEmail = "stranger@example.com";
    expect((await getStreamSources()).status).toBe(403);
  });

  it("allows owner to save stream sources", async () => {
    const putRes = await putStreamSources(
      new NextRequest("http://localhost/api/admin/stream-sources", {
        method: "PUT",
        headers: {
          origin: "http://localhost",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          sources: [
            {
              id: "s1",
              name: "Lab",
              enabled: true,
              baseUrl: "https://example.com",
              protocol: "stremio_addon",
              sortOrder: 0,
            },
          ],
        }),
      })
    );
    expect(putRes.status).toBe(200);
    const list = await getStreamSources();
    expect(list.status).toBe(200);
    const body = (await list.json()) as { sources: Array<{ name: string }> };
    expect(body.sources[0]?.name).toBe("Lab");
  });

  it("returns unavailable with a reason when no sources return streams", async () => {
    const res = await postPlaybackResolve(
      new NextRequest("http://localhost/api/admin/playback/resolve", {
        method: "POST",
        body: JSON.stringify({
          kind: "movie",
          imdbId: "tt0111161",
        }),
      })
    );
    expect(res.status).toBe(404);
    const body = (await res.json()) as { streams?: unknown[]; message: string };
    expect(body.streams).toBeUndefined();
    expect(body.message).toMatch(/No source could play this/);
  });
});

describe("admin settings endpoints", () => {
  it("saves announcement and exposes publicly when enabled", async () => {
    const putRes = await putAnnouncement(
      new NextRequest("http://localhost/api/admin/announcement", {
        method: "PUT",
        body: JSON.stringify({
          enabled: true,
          message: "Hello viewers",
          severity: "info",
        }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(putRes.status).toBe(200);
    const pub = await getPublic();
    const data = await pub.json();
    expect(data.announcement?.message).toBe("Hello viewers");
  });

  it("rejects bad CTA URL for owner", async () => {
    const res = await putCta(
      new NextRequest("http://localhost/api/admin/expired-cta", {
        method: "PUT",
        body: JSON.stringify({
          enabled: true,
          ctaHeadline: "x",
          buttonLabel: "y",
          url: "javascript:void(0)",
          buttonBadge: "",
          ctaSubtext: "",
        }),
        headers: { "content-type": "application/json" },
      })
    );
    expect(res.status).toBe(400);
    const err = await res.json();
    expect(typeof err.error).toBe("string");
    expect(err.error.length).toBeGreaterThan(0);
  });

  it("persists admin-panel expired CTA PUT body and serves it on refresh", async () => {
    const payload: AdminExpiredCtaPutPayload = {
      enabled: true,
      ctaHeadline: "Need a new line?",
      ctaSubtext: "Trusted providers open in your browser.",
      buttonLabel: "Browse providers",
      url: "iptvwebplayer.org/providers",
      buttonBadge: "Partner",
    };
    const putRes = await putCta(
      new NextRequest("http://localhost/api/admin/expired-cta", {
        method: "PUT",
        body: buildAdminExpiredCtaPutBody(payload),
        headers: { "content-type": "application/json" },
      })
    );
    expect(putRes.status).toBe(200);
    const getRes = await getExpiredCta();
    expect(getRes.status).toBe(200);
    const loaded = await getRes.json();
    expect(loaded.config.enabled).toBe(true);
    expect(loaded.config.ctaHeadline).toBe(payload.ctaHeadline);
    expect(loaded.config.url).toMatch(/^https:\/\/iptvwebplayer\.org/);
    const pub = await getPublic();
    const data = await pub.json();
    expect(data.expiredCta?.buttonLabel).toBe(payload.buttonLabel);
  });

  it("persists owner-style save: https URL only + smart quotes (empty headline/label)", async () => {
    const payload: AdminExpiredCtaPutPayload = {
      enabled: true,
      ctaHeadline: "",
      ctaSubtext: "",
      buttonLabel: "",
      url: "\u201chttps://iptvwebplayer.org/providers\u201d",
      buttonBadge: "",
    };
    const putRes = await putCta(
      new NextRequest("http://localhost/api/admin/expired-cta", {
        method: "PUT",
        body: buildAdminExpiredCtaPutBody(payload),
        headers: { "content-type": "application/json" },
      })
    );
    expect(putRes.status).toBe(200);
    const body = await putRes.json();
    expect(body.config.ctaHeadline).toBe(EXPIRED_CTA_DEFAULT_HEADLINE);
    expect(body.config.buttonLabel).toBe(EXPIRED_CTA_DEFAULT_BUTTON_LABEL);
    expect(body.config.url).toMatch(/^https:\/\/iptvwebplayer\.org/);
  });
});