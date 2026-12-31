import { describe, expect, it } from "vitest";
import {
  fillEmbedPlayerTemplate,
  parseHttpOrHttpsUrlTemplate,
} from "@/lib/stream-sources/embed-template";
import { validateStreamSourcesPayload } from "@/lib/stream-sources/store";

describe("embed URL templates", () => {
  it("accepts http and https templates with placeholders", () => {
    expect(
      parseHttpOrHttpsUrlTemplate(
        "http://media.local/embed/movie/{tmdbId}"
      )
    ).toBeTruthy();
    expect(
      parseHttpOrHttpsUrlTemplate(
        "https://media.local/embed/tv/{tmdbId}/{season}/{episode}"
      )
    ).toBeTruthy();
  });

  it("rejects unsafe schemes", () => {
    expect(parseHttpOrHttpsUrlTemplate("javascript:alert(1)")).toBeNull();
    expect(parseHttpOrHttpsUrlTemplate("ftp://media.local/x")).toBeNull();
  });

  it("fills movie template with tmdb id", () => {
    const url = fillEmbedPlayerTemplate(
      "http://media.local/embed/movie/{tmdbId}",
      { imdbId: "tt0111161", tmdbId: "278" }
    );
    expect(url).toBe("http://media.local/embed/movie/278");
  });

  it("returns null when template needs tmdb but metadata has none", () => {
    const url = fillEmbedPlayerTemplate(
      "http://media.local/embed/movie/{tmdbId}",
      { imdbId: "tt0111161", tmdbId: null }
    );
    expect(url).toBeNull();
  });

  it("fills tv template with season and episode", () => {
    const url = fillEmbedPlayerTemplate(
      "http://media.local/embed/tv/{imdbId}/{season}/{episode}",
      { imdbId: "tt0944947", season: 2, episode: 5 }
    );
    expect(url).toBe(
      "http://media.local/embed/tv/tt0944947/2/5"
    );
  });

  it("validates embed sources in admin payload", () => {
    const ok = validateStreamSourcesPayload([
      {
        id: "e1",
        name: "LAN",
        enabled: true,
        baseUrl: "",
        protocol: "embed_player",
        embedMovieUrlTemplate: "http://media.local/m/{imdbId}",
        embedTvUrlTemplate:
          "http://media.local/t/{imdbId}/{season}/{episode}",
        sortOrder: 0,
      },
    ]);
    expect(ok.ok).toBe(true);
    const bad = validateStreamSourcesPayload([
      {
        id: "e2",
        name: "Bad",
        enabled: true,
        protocol: "embed_player",
        embedMovieUrlTemplate: "ftp://media.local/m",
        embedTvUrlTemplate: "http://media.local/t/{season}/{episode}",
        sortOrder: 0,
      },
    ]);
    expect(bad.ok).toBe(false);
  });
});