import { describe, expect, it } from "vitest";
import {
  fillProviderUrlTemplate,
  validateProviderUrlTemplate,
  validateTemplatePlaceholdersStrict,
} from "@/lib/video-providers/template";

describe("provider url templates", () => {
  it("rejects unknown placeholders", () => {
    const result = validateProviderUrlTemplate(
      "https://cdn.example/{evil}/movie"
    );
    expect(result.ok).toBe(false);
  });

  it("rejects wrong casing and nested braces", () => {
    expect(validateTemplatePlaceholdersStrict("{Media_ID}").ok).toBe(false);
    expect(validateTemplatePlaceholdersStrict("{{media_id}}").ok).toBe(false);
    expect(validateTemplatePlaceholdersStrict("{media_id").ok).toBe(false);
    expect(validateTemplatePlaceholdersStrict("{foo-bar}").ok).toBe(false);
  });

  it("rejects javascript injection", () => {
    expect(validateProviderUrlTemplate("javascript:alert(1)").ok).toBe(false);
  });

  it("url-encodes imdb id values", () => {
    const url = fillProviderUrlTemplate(
      "https://media.example.internal/v/{imdb_id}",
      { imdbId: "tt 01" }
    );
    expect(url).toBe("https://media.example.internal/v/tt%2001");
  });

  it("allows http only on explicit allowlist", () => {
    expect(
      validateProviderUrlTemplate(
        "http://media.example.internal/hls/{media_id}/master.m3u8",
        { httpAllowlistHosts: [] }
      ).ok
    ).toBe(false);
    const result = validateProviderUrlTemplate(
      "http://media.example.internal/hls/{media_id}/master.m3u8",
      { httpAllowlistHosts: ["media.example.internal"] }
    );
    expect(result.ok).toBe(true);
  });

  it("requires tmdb when template asks for it", () => {
    expect(
      fillProviderUrlTemplate("https://x/{tmdb_id}", { imdbId: "tt1" })
    ).toBeNull();
  });
});