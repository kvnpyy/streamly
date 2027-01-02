import { describe, expect, it } from "vitest";
import {
  M3U_PORTAL_URL_PARSE_ERROR,
  resolveProviderCredsInput,
} from "@/lib/resolve-provider-creds-input";

describe("resolveProviderCredsInput", () => {
  it("parses M3U portal URLs", () => {
    const r = resolveProviderCredsInput({
      mode: "m3u",
      server: "",
      username: "",
      password: "",
      m3uUrl:
        "http://example.test/get.php?username=demo&password=secret&type=m3u_plus",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.creds).toMatchObject({
      kind: "xtream",
      server: "http://example.test",
      username: "demo",
      password: "secret",
      playlistUrl: "",
    });
  });

  it("accepts plain http M3U playlist URLs without credentials", () => {
    const r = resolveProviderCredsInput({
      mode: "m3u",
      server: "",
      username: "",
      password: "",
      m3uUrl: "http://example.test/playlist.m3u",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.creds).toEqual({
      kind: "plain-m3u",
      server: "",
      username: "",
      password: "",
      playlistUrl: "http://example.test/playlist.m3u",
    });
  });

  it("returns a clear error when an M3U link cannot be parsed", () => {
    const r = resolveProviderCredsInput({
      mode: "m3u",
      server: "",
      username: "",
      password: "",
      m3uUrl: "not-a-url",
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.error).toBe(M3U_PORTAL_URL_PARSE_ERROR);
  });

  it("normalizes Xtream server fields", () => {
    const r = resolveProviderCredsInput({
      mode: "xtream",
      server: "http://example.test:8080/",
      username: " user ",
      password: "pass",
      m3uUrl: "",
    });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.creds).toMatchObject({
      kind: "xtream",
      server: "http://example.test:8080",
      username: "user",
    });
  });
});