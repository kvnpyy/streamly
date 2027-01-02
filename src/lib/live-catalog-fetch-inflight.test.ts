import { describe, expect, it, vi } from "vitest";
import { fetchLiveCatalogForPlaylistDeduped } from "@/lib/live-catalog-fetch-inflight";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";

vi.mock("@/lib/iptv-playlist-server", () => ({
  fetchLiveCatalogForPlaylist: vi.fn(
    () =>
      new Promise((resolve) => {
        setTimeout(
          () =>
            resolve({
              categories: [],
              streams: [],
              countByCategoryId: {},
            }),
          40
        );
      })
  ),
}));

const creds: IptvPlaylistCredentials = {
  kind: "plain-m3u",
  playlistUrl: "http://example.test/a.m3u",
  server: "",
  username: "",
  password: "",
};

describe("fetchLiveCatalogForPlaylistDeduped", () => {
  it("shares one in-flight promise per cache key", async () => {
    const { fetchLiveCatalogForPlaylist } = await import(
      "@/lib/iptv-playlist-server"
    );
    const key = "plain-m3u-test-key";
    const a = fetchLiveCatalogForPlaylistDeduped(creds, key);
    const b = fetchLiveCatalogForPlaylistDeduped(creds, key);
    expect(a).toBe(b);
    await a;
    expect(fetchLiveCatalogForPlaylist).toHaveBeenCalledTimes(1);
  });
});