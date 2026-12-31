import { __resetDbCacheForTests, getDb } from "@/db";
import { users } from "@/db/schema";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAdminStreamSources } from "@/lib/stream-sources/store";
import { setSourcesModeForUser } from "@/lib/stream-sources/mode";
import { resolveStreamSourcesAccess } from "@/lib/stream-sources/access-resolve";
import { PUT as putUserMode } from "@/app/api/admin/stream-sources/user-mode/route";
import { POST as adminResolve } from "@/app/api/admin/playback/resolve/route";
import {
  decideCatalogPlayback,
  sourcesAccessReady,
} from "@/lib/stream-sources/playback-decision";
import { streamSourceSaveWarnings } from "@/lib/stream-sources/save-warnings";
import { resolveSourcesSequential } from "@/lib/stream-sources/catalog-resolve-sequential";

let sessionEmail: string | null = null;
let sessionId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () =>
    sessionEmail && sessionId
      ? { user: { id: sessionId, email: sessionEmail } }
      : null,
}));

vi.mock("@/lib/vod-metadata/cinemeta", () => ({
  fetchCinemetaMeta: async () => null,
  cinemetaMetaToCatalog: () => null,
}));

const ENV = "STREAMLY_ADMIN_EMAILS";
let dbPath = "";

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(os.tmpdir(), `streamly-fix-${Date.now()}-${Math.random()}.db`);
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env[ENV] = "owner@streamly.test";
  sessionId = "owner";
  sessionEmail = "owner@streamly.test";
  await getDb()
    .insert(users)
    .values([
      {
        id: "owner",
        email: "owner@streamly.test",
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
      protocol: "json_template",
      streamUrlTemplate: "{base}/embed/movie/{id}",
      sortOrder: 0,
    },
  ]);
});

afterEach(() => {
  vi.restoreAllMocks();
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  delete process.env[ENV];
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

async function setFallback(enabled: boolean) {
  const { saveStreamSourcesSiteOptions } = await import(
    "@/lib/stream-sources/settings"
  );
  await saveStreamSourcesSiteOptions({ iptvFallbackEnabled: enabled });
}

function jsonReq(url: string, body: unknown, method = "POST") {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

describe("admin self-toggle with no grants", () => {
  it("lets an admin turn on Sources mode for their own account without grants", async () => {
    const res = await putUserMode(
      jsonReq(
        "http://localhost/api/admin/stream-sources/user-mode",
        { userId: "owner", enabled: true },
        "PUT"
      )
    );
    expect(res.status).toBe(200);
    const access = await resolveStreamSourcesAccess({
      user: { id: "owner", email: "owner@streamly.test" },
      expires: "",
    });
    expect(access.sourcesMode).toBe(true);
  });

  it("shows a self toggle at the top of the admin Sources panel", () => {
    const panel = fs.readFileSync(
      path.join(process.cwd(), "src/components/admin/AdminStreamSourcesPanel.tsx"),
      "utf8"
    );
    const toggle = fs.readFileSync(
      path.join(process.cwd(), "src/components/admin/AdminOwnSourcesModeToggle.tsx"),
      "utf8"
    );
    expect(toggle).toContain("Use Sources mode on my account");
    const toggleAt = panel.indexOf("<AdminOwnSourcesModeToggle");
    const listAt = panel.indexOf("<ul");
    expect(toggleAt).toBeGreaterThan(-1);
    expect(toggleAt).toBeLessThan(listAt);
  });
});

describe("fallback on the admin resolve path", () => {
  beforeEach(async () => {
    await setSourcesModeForUser({
      userId: "owner",
      enabled: true,
      enabledByUserId: "owner",
    });
  });

  it("fallback off never returns the IPTV playlist and explains why", async () => {
    await setFallback(false);
    const res = await adminResolve(
      jsonReq("http://localhost/api/admin/playback/resolve", {
        kind: "movie",
        imdbId: "tt0000001",
      })
    );
    const body = (await res.json()) as {
      streams?: Array<{ sourceLabel?: string; sourceName?: string }>;
      message?: string;
    };
    expect(res.status).toBe(404);
    expect(body.streams ?? []).toHaveLength(0);
    expect(body.message).toMatch(/No source could play this/);
  });

  it("client keeps the IPTV base out of playback when fallback is off", () => {
    const off = decideCatalogPlayback({
      accessReady: true,
      canUseSources: true,
      iptvFallbackEnabled: false,
      hasPlaylistBase: true,
      pick: "auto",
      resolved: { ok: false, reason: "no_source_stream" },
    });
    expect(off.action).toBe("unavailable");
    if (off.action === "unavailable") {
      expect(off.message).toMatch(/No source could play this/);
      expect(off.message).toMatch(/fallback/i);
    }
    const resolvedWithBase = decideCatalogPlayback({
      accessReady: true,
      canUseSources: true,
      iptvFallbackEnabled: false,
      hasPlaylistBase: true,
      pick: "auto",
      resolved: { ok: true, includesPlaylist: false },
    });
    expect(resolvedWithBase).toEqual({
      action: "play-resolved",
      attachPlaylistFallback: false,
    });
  });

  it("fallback on plays IPTV when no source resolves", () => {
    const on = decideCatalogPlayback({
      accessReady: true,
      canUseSources: true,
      iptvFallbackEnabled: true,
      hasPlaylistBase: true,
      pick: "auto",
      resolved: { ok: false, reason: "no_source_stream" },
    });
    expect(on).toEqual({ action: "play-playlist" });
    const resolved = decideCatalogPlayback({
      accessReady: true,
      canUseSources: true,
      iptvFallbackEnabled: true,
      hasPlaylistBase: true,
      pick: "auto",
      resolved: { ok: true, includesPlaylist: false },
    });
    expect(resolved).toEqual({
      action: "play-resolved",
      attachPlaylistFallback: true,
    });
  });
});

describe("access-loading race", () => {
  it("does not decide playback before access is known", () => {
    const pending = decideCatalogPlayback({
      accessReady: false,
      canUseSources: false,
      iptvFallbackEnabled: true,
      hasPlaylistBase: true,
      pick: "auto",
      resolved: null,
    });
    expect(pending).toEqual({ action: "wait" });
  });

  it("treats access as unknown while the session or query is loading", () => {
    expect(
      sourcesAccessReady({ sessionStatus: "loading", fetched: false, errored: false })
    ).toBe(false);
    expect(
      sourcesAccessReady({ sessionStatus: "authenticated", fetched: false, errored: false })
    ).toBe(false);
    expect(
      sourcesAccessReady({ sessionStatus: "authenticated", fetched: true, errored: false })
    ).toBe(true);
    expect(
      sourcesAccessReady({ sessionStatus: "unauthenticated", fetched: false, errored: false })
    ).toBe(true);
  });

  it("disables Play on movie and series pages until access is known", () => {
    for (const file of [
      "src/app/app/movies/[id]/page.tsx",
      "src/app/app/series/[id]/page.tsx",
      "src/components/sources/CatalogImdbMovieDetail.tsx",
      "src/components/sources/CatalogImdbSeriesDetail.tsx",
    ]) {
      const src = fs.readFileSync(path.join(process.cwd(), file), "utf8");
      expect(src, file).toContain("useSourcesAccessState");
    }
  });
});

describe("save-time warnings", () => {
  it("suggests the Embed player type for a json_template URL containing /embed/", () => {
    const w = streamSourceSaveWarnings(
      {
        id: "a",
        name: "A",
        enabled: true,
        baseUrl: "https://media.example.test",
        protocol: "json_template",
        streamUrlTemplate: "{base}/embed/movie/{id}",
        sortOrder: 0,
      },
      { siteIsHttps: true }
    );
    expect(w.join(" ")).toMatch(/Embed player/);
  });

  it("warns about mixed content for http or bare IP embed templates on HTTPS", () => {
    const http = streamSourceSaveWarnings(
      {
        id: "b",
        name: "B",
        enabled: true,
        baseUrl: "",
        protocol: "embed_player",
        embedMovieUrlTemplate: "http://media.example.test/embed/movie/{tmdbId}",
        embedTvUrlTemplate: "https://media.example.test/embed/tv/{tmdbId}/{season}/{episode}",
        sortOrder: 0,
      },
      { siteIsHttps: true }
    );
    expect(http.join(" ")).toMatch(/mixed content/i);
    const ip = streamSourceSaveWarnings(
      {
        id: "c",
        name: "C",
        enabled: true,
        baseUrl: "",
        protocol: "embed_player",
        embedMovieUrlTemplate: "https://192.0.2.10:8443/embed/movie/{tmdbId}",
        embedTvUrlTemplate: "https://192.0.2.10:8443/embed/tv/{tmdbId}/{season}/{episode}",
        sortOrder: 0,
      },
      { siteIsHttps: true }
    );
    expect(ip.join(" ")).toMatch(/mixed content|certificate/i);
    const ok = streamSourceSaveWarnings(
      {
        id: "d",
        name: "D",
        enabled: true,
        baseUrl: "",
        protocol: "embed_player",
        embedMovieUrlTemplate: "https://media.example.test/embed/movie/{tmdbId}",
        embedTvUrlTemplate: "https://media.example.test/embed/tv/{tmdbId}/{season}/{episode}",
        sortOrder: 0,
      },
      { siteIsHttps: true }
    );
    expect(ok).toEqual([]);
  });
});

describe("resolve logging redaction", () => {
  it("logs user id, source id, outcome and reason without URLs, IPs or templates", async () => {
    const lines: string[] = [];
    for (const m of ["log", "info", "warn", "error", "debug"] as const) {
      vi.spyOn(console, m).mockImplementation((...args: unknown[]) => {
        lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
      });
    }
    await saveAdminStreamSources([
      {
        id: "emb1",
        name: "Embed",
        enabled: true,
        baseUrl: "",
        protocol: "embed_player",
        embedMovieUrlTemplate: "https://192.0.2.10/embed/movie/{tmdbId}",
        embedTvUrlTemplate: "https://embed.example.test/embed/tv/{tmdbId}/{season}/{episode}",
        sortOrder: 0,
      },
      {
        id: "js1",
        name: "Json",
        enabled: true,
        baseUrl: "https://json.example.test",
        protocol: "json_template",
        streamUrlTemplate: "{base}/embed/movie/{id}.json",
        sortOrder: 1,
      },
    ]);
    await resolveSourcesSequential(
      [
        {
          id: "emb1",
          name: "Embed",
          enabled: true,
          baseUrl: "",
          protocol: "embed_player",
          embedMovieUrlTemplate: "https://192.0.2.10/embed/movie/{tmdbId}",
          sortOrder: 0,
        },
        {
          id: "js1",
          name: "Json",
          enabled: true,
          baseUrl: "https://json.example.test",
          protocol: "json_template",
          streamUrlTemplate: "{base}/embed/movie/{id}.json",
          sortOrder: 1,
        },
      ],
      { kind: "movie", imdbId: "tt0000001" },
      async () => {
        throw new Error("connect ECONNREFUSED https://json.example.test/embed/movie/tt0000001.json");
      },
      { userId: "owner" }
    );
    await setFallback(false);
    await adminResolve(
      jsonReq("http://localhost/api/admin/playback/resolve", {
        kind: "movie",
        imdbId: "tt0000001",
      })
    );
    const { POST: sharedResolve } = await import(
      "@/app/api/playback/sources/resolve/route"
    );
    await sharedResolve(
      jsonReq("http://localhost/api/playback/sources/resolve", {
        kind: "movie",
        imdbId: "tt0000001",
      })
    );
    expect(lines.length).toBeGreaterThan(0);
    const joined = lines.join("\n");
    expect(joined).toContain("owner");
    expect(joined).toMatch(/emb1|js1|s1/);
    for (const line of lines) {
      expect(line).not.toMatch(/https?:\/\//i);
      expect(line).not.toMatch(/\b\d{1,3}(\.\d{1,3}){3}\b/);
      expect(line).not.toMatch(/\{(tmdbId|imdbId|season|episode|base|type|id)\}/);
      expect(line).not.toMatch(/example\.test|\/embed\//);
    }
  });
});
