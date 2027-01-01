import { __resetDbCacheForTests, getDb } from "@/db";
import { streamSourceGrants, users } from "@/db/schema";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { saveAdminStreamSources } from "@/lib/stream-sources/store";
import type { AdminStreamSource } from "@/lib/stream-sources/types";

let sessionEmail: string | null = null;
let sessionId: string | null = null;

vi.mock("@/auth", () => ({
  auth: async () =>
    sessionEmail && sessionId
      ? { user: { id: sessionId, email: sessionEmail } }
      : null,
}));

vi.mock("@/lib/vod-metadata/cinemeta", () => ({
  fetchCinemetaMeta: async () => ({ imdb_id: "tt0111161", moviedb_id: 278 }),
  cinemetaMetaToCatalog: () => ({
    name: "Test",
    imdbId: "tt0111161",
    tmdbId: "278",
    year: "1994",
    poster: null,
    description: null,
    runtime: null,
    rating: null,
    genres: [],
  }),
}));

import { POST as postSharedResolve } from "@/app/api/playback/sources/resolve/route";

const EMBED_SOURCE: AdminStreamSource = {
  id: "embed-1",
  name: "LAN embed",
  enabled: true,
  baseUrl: "",
  protocol: "embed_player",
  embedMovieUrlTemplate: "http://media.local/embed/movie/{tmdbId}",
  embedTvUrlTemplate:
    "http://media.local/embed/tv/{tmdbId}/{season}/{episode}",
  sortOrder: 0,
};

let dbPath = "";

beforeEach(async () => {
  __resetDbCacheForTests();
  dbPath = path.join(
    os.tmpdir(),
    `streamly-embed-${Date.now()}-${Math.random()}.db`
  );
  process.env.DATABASE_URL = `file:${dbPath}`;
  process.env.STREAMLY_ADMIN_EMAILS = "owner@streamly.test";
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
      {
        id: "stranger",
        email: "stranger@streamly.test",
        emailVerifiedAt: new Date(),
        createdAt: new Date(),
      },
    ]);
  await saveAdminStreamSources([EMBED_SOURCE]);
  await getDb().insert(streamSourceGrants).values({
    sourceId: "embed-1",
    userId: "friend",
    grantedByUserId: "owner",
    grantedAt: new Date(),
  });
});

afterEach(() => {
  __resetDbCacheForTests();
  delete process.env.DATABASE_URL;
  delete process.env.STREAMLY_ADMIN_EMAILS;
  sessionEmail = null;
  sessionId = null;
  for (const suffix of ["", "-wal", "-shm"]) {
    const f = dbPath + suffix;
    if (fs.existsSync(f)) fs.unlinkSync(f);
  }
});

describe("embed player resolve", () => {
  it("granted user receives filled embed url without templates", async () => {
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
    expect(body.streams[0]?.url).toBe("http://media.local/embed/movie/278");
    expect(body.streams[0]?.embed).toBe(true);
    expect(raw).not.toContain("{tmdbId}");
    expect(raw).not.toContain("embed/movie/{");
  });

  it("fills underscore tmdb placeholders for a picked IPTV movie and episode", async () => {
    await saveAdminStreamSources([
      {
        ...EMBED_SOURCE,
        embedMovieUrlTemplate: "http://media.local/embed/movie/{tmdb_id}",
        embedTvUrlTemplate:
          "http://media.local/embed/tv/{tmdb_id}?season={season}&episode={episode}",
      },
    ]);
    const movie = await postSharedResolve(
      new NextRequest("http://localhost/api/playback/sources/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "movie",
          imdbId: "tt0111161",
          sourceId: "embed-1",
        }),
      })
    );
    expect(movie.status).toBe(200);
    const movieBody = await movie.json();
    expect(movieBody.streams[0]?.url).toBe("http://media.local/embed/movie/278");

    const episode = await postSharedResolve(
      new NextRequest("http://localhost/api/playback/sources/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          kind: "series",
          imdbId: "tt0903747",
          season: 2,
          episode: 5,
          sourceId: "embed-1",
        }),
      })
    );
    expect(episode.status).toBe(200);
    const episodeBody = await episode.json();
    expect(episodeBody.streams[0]?.url).toBe(
      "http://media.local/embed/tv/278?season=2&episode=5"
    );
  });

  it("stranger never receives embed templates", async () => {
    sessionId = "stranger";
    sessionEmail = "stranger@streamly.test";
    const res = await postSharedResolve(
      new NextRequest("http://localhost/api/playback/sources/resolve", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ kind: "movie", imdbId: "tt0111161" }),
      })
    );
    expect(res.status).toBe(403);
  });
});