import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import { purgeLiveCatalogCacheForPlaylist } from "@/lib/live-catalog-server-cache";
import {
  deleteLiveCatalogDiskFiles,
  liveCatalogDiskKey,
  readLiveCatalogDisk,
  writeCatalogDisk,
  writeLiveCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";
import type { IptvPlaylistCredentials } from "@/lib/iptv-provider-creds";

describe("live catalog disk purge", () => {
  it("deleteLiveCatalogDiskFiles removes m3ubin and legacy json", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-purge-"));
    process.env.XTREAM_CACHE_DIR = tmp;
    const creds: IptvPlaylistCredentials = {
      kind: "plain-m3u",
      playlistUrl: "http://example.test/list.m3u",
      server: "",
      username: "",
      password: "",
    };
    const key = liveCatalogDiskKey(creds);
    const body =
      "#EXTM3U\n#EXTINF:-1 group-title=\"A\",One\nhttp://cdn.test/1.m3u8\n";
    const built = await buildM3uLiveCatalogFromStream(Readable.from([body]));
    await writeLiveCatalogDisk(key, {
      categories: built.columns.categories,
      streams: [],
      m3uColumns: built.columns,
    });
    await writeCatalogDisk(key, { categories: [], streams: [] });
    expect(fs.existsSync(path.join(tmp, `${key}.m3ubin`))).toBe(true);
    expect(fs.existsSync(path.join(tmp, `${key}.json`))).toBe(true);

    await deleteLiveCatalogDiskFiles(key);
    expect(fs.existsSync(path.join(tmp, `${key}.m3ubin`))).toBe(false);
    expect(fs.existsSync(path.join(tmp, `${key}.json`))).toBe(false);
  });

  it("purgeLiveCatalogCacheForPlaylist clears disk for playlist creds", async () => {
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-purge-2-"));
    process.env.XTREAM_CACHE_DIR = tmp;
    const creds: IptvPlaylistCredentials = {
      kind: "plain-m3u",
      playlistUrl: "https://provider.test/playlist/get.php?u=1",
      server: "",
      username: "",
      password: "",
    };
    const key = liveCatalogDiskKey(creds);
    const built = await buildM3uLiveCatalogFromStream(
      Readable.from([
        "#EXTM3U\n#EXTINF:-1 group-title=\"G\",Ch\nhttp://h/c.m3u8\n",
      ])
    );
    await writeLiveCatalogDisk(key, {
      categories: built.columns.categories,
      streams: [],
      m3uColumns: built.columns,
    });
    expect(await readLiveCatalogDisk(key)).toBeTruthy();
    await purgeLiveCatalogCacheForPlaylist(creds);
    expect(fs.existsSync(path.join(tmp, `${key}.m3ubin`))).toBe(false);
    expect(await readLiveCatalogDisk(key)).toBeNull();
  });
});