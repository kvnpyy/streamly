import { describe, expect, it } from "vitest";
import {
  applyEmbedPreferencePlaceholders,
  embedPathAndQuery,
  fillEmbedPlayerTemplate,
} from "@/lib/stream-sources/embed-template";
import {
  embedMessageKind,
  embedOriginFromUrl,
  isTrustedEmbedMessage,
} from "@/lib/stream-sources/embed-events";
import fs from "node:fs";
import path from "node:path";

describe("embed URL building", () => {
  it("builds a movie URL from the underscore tmdb placeholder", () => {
    const url = fillEmbedPlayerTemplate(
      "https://embed.example/embed/movie/{tmdb_id}",
      { imdbId: "tt0137523", tmdbId: "550" }
    );
    expect(url).toBe("https://embed.example/embed/movie/550");
  });

  it("builds an episode URL with plain season and episode and keeps the query", () => {
    const url = fillEmbedPlayerTemplate(
      "https://embed.example/embed/tv/{tmdb_id}?season={season}&episode={episode}",
      { imdbId: "tt0903747", tmdbId: "1396", season: 1, episode: 2 }
    );
    expect(url).toBe(
      "https://embed.example/embed/tv/1396?season=1&episode=2"
    );
    expect(url).not.toContain("%3F");
    expect(url).not.toContain("%26");
  });

  it("rejects an IMDb id used as the tmdb id", () => {
    expect(
      fillEmbedPlayerTemplate("https://embed.example/embed/movie/{tmdbId}", {
        imdbId: "tt0137523",
        tmdbId: "tt0137523",
      })
    ).toBeNull();
  });

  it("rejects leftover unknown placeholders instead of sending them", () => {
    expect(
      fillEmbedPlayerTemplate("https://embed.example/embed/movie/{title}", {
        imdbId: "tt0137523",
        tmdbId: "550",
      })
    ).toBeNull();
  });

  it("leaves optional preference placeholders until the player fills them", () => {
    const url = fillEmbedPlayerTemplate(
      "https://embed.example/embed/movie/{tmdbId}?autoplay={autoplay}&muted={muted}",
      { imdbId: "tt0137523", tmdbId: "550" }
    );
    expect(url).toBe(
      "https://embed.example/embed/movie/550?autoplay={autoplay}&muted={muted}"
    );
    expect(
      applyEmbedPreferencePlaceholders(url!, { autoplay: true, muted: false })
    ).toBe("https://embed.example/embed/movie/550?autoplay=1&muted=0");
    expect(
      applyEmbedPreferencePlaceholders("https://embed.example/embed/movie/550", {
        autoplay: true,
        muted: true,
      })
    ).toBe("https://embed.example/embed/movie/550");
  });

  it("logs only the path and query", () => {
    expect(
      embedPathAndQuery(
        "https://embed.example/embed/tv/1396?season=1&episode=2"
      )
    ).toBe("/embed/tv/1396?season=1&episode=2");
  });
});

describe("embed message trust", () => {
  const frame = {};
  const origin = embedOriginFromUrl("https://embed.example/embed/movie/550");

  it("ignores a spoofed origin", () => {
    expect(
      isTrustedEmbedMessage(
        { origin: "https://evil.example", source: frame },
        origin,
        frame
      )
    ).toBe(false);
  });

  it("ignores a message from another window on the embed origin", () => {
    expect(
      isTrustedEmbedMessage(
        { origin: "https://embed.example", source: {} },
        origin,
        frame
      )
    ).toBe(false);
  });

  it("accepts the active embed origin and iframe window", () => {
    expect(
      isTrustedEmbedMessage(
        { origin: "https://embed.example", source: frame },
        origin,
        frame
      )
    ).toBe(true);
  });

  it("recognizes generic error and ended messages", () => {
    expect(embedMessageKind({ type: "error" })).toBe("error");
    expect(embedMessageKind("player:error")).toBe("error");
    expect(embedMessageKind({ event: "provider:ended" })).toBe("ended");
    expect(embedMessageKind({ type: "progress" })).toBeNull();
  });
});

describe("embed prefetch", () => {
  it("never prefetches or preloads embed URLs", () => {
    const root = path.join(process.cwd(), "src");
    const hits: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) walk(full);
        else if (/\.(ts|tsx)$/.test(entry.name) && !entry.name.includes(".test.")) {
          const text = fs.readFileSync(full, "utf8");
          if (/rel=["'](?:prefetch|preload)["']/.test(text) && /embed/i.test(text)) {
            hits.push(full);
          }
          if (/router\.prefetch\([^)]*embed/i.test(text)) hits.push(full);
        }
      }
    };
    walk(root);
    expect(hits).toEqual([]);
  });
});
