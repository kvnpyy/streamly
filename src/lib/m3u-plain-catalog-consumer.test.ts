import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { collectRegionalShelfPreview } from "@/lib/live-category-shelf";
import {
  catalogStreamLookup,
  type LiveCatalogCacheEntry,
} from "@/lib/live-catalog-server-cache";
import { searchLiveCatalog } from "@/lib/live-catalog-search-server";
import { materializeLiveCatalogStreams } from "@/lib/live-catalog-stream-map";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import { materializeM3uLiveStream } from "@/lib/m3u-compact-catalog";
import type { PlainM3uPlaylistCredentials } from "@/lib/iptv-provider-creds";
import { buildLivePlayUrl } from "@/lib/xtream";

async function fixtureEntry(): Promise<LiveCatalogCacheEntry> {
  const body = Readable.from(
    [
      "#EXTM3U",
      '#EXTINF:-1 group-title="Sports",Zebra Sports HD',
      "http://streams.example.test/live/stream-99.m3u8",
      '#EXTINF:-1 group-title="News",UK: Sky News',
      "http://streams.example.test/live/stream-100.m3u8",
    ].join("\n") + "\n"
  );
  const { columns } = await buildM3uLiveCatalogFromStream(body);
  const bundle = {
    categories: columns.categories,
    streams: [],
    countByCategoryId: columns.countByCategoryId,
    m3uStreamUrlPrefix: columns.m3uStreamUrlPrefix,
  };
  const index: Record<string, number[]> = {};
  for (let i = 0; i < columns.nameOff.length - 1; i++) {
    const cat = columns.categories[columns.cat[i]!];
    if (!cat) continue;
    const id = String(cat.category_id);
    (index[id] ??= []).push(i + 1);
  }
  return {
    bundle,
    index,
    streamById: null,
    m3uColumns: columns,
    at: Date.now(),
  };
}

const PLAIN_M3U_CREDS: PlainM3uPlaylistCredentials = {
  kind: "plain-m3u",
  playlistUrl: "http://playlist.example.test/big.m3u",
  server: "",
  username: "",
  password: "",
};

function expectHttpDirectSource(stream: { direct_source?: string } | undefined) {
  expect(stream?.direct_source).toMatch(/^https?:\/\//);
  expect(stream?.direct_source).not.toMatch(/^\/api\/stream/);
}

describe("plain M3U materialized streams expose full direct_source URLs", () => {
  it("materializeM3uLiveStream applies the shared URL prefix", async () => {
    const entry = await fixtureEntry();
    const row = materializeM3uLiveStream(entry.m3uColumns!, 1)!;
    expectHttpDirectSource(row);
    expect(row.direct_source).toBe(
      "http://streams.example.test/live/stream-99.m3u8"
    );
  });

  it("searchLiveCatalog returns playable URLs", async () => {
    const entry = await fixtureEntry();
    const source = {
      streamById: entry.streamById,
      m3uColumns: entry.m3uColumns,
      bundle: entry.bundle,
    };
    const result = searchLiveCatalog(entry.bundle, entry.index, source, {
      q: "zebra",
    });
    expect(result.matches.length).toBe(1);
    expectHttpDirectSource(result.matches[0]);
  });

  it("materializeLiveCatalogStreams (channels) returns full URLs", async () => {
    const entry = await fixtureEntry();
    const rows = materializeLiveCatalogStreams(entry, [1, 2], 2);
    expect(rows).toHaveLength(2);
    for (const row of rows) expectHttpDirectSource(row);
  });

  it("catalogStreamLookup (shelf-batch / shelves / on-air) returns full URLs", async () => {
    const entry = await fixtureEntry();
    const byId = catalogStreamLookup(entry);
    expectHttpDirectSource(byId.get(1));
    const preview = collectRegionalShelfPreview(
      [1, 2],
      (id) => byId.get(id),
      "Sports",
      "Europe",
      2
    );
    expect(preview.length).toBeGreaterThan(0);
    for (const row of preview) expectHttpDirectSource(row);
  });

  it("buildLivePlayUrl (playback / continue watching) proxies the absolute URL", async () => {
    const entry = await fixtureEntry();
    const stream = materializeM3uLiveStream(entry.m3uColumns!, 1)!;
    const url = buildLivePlayUrl(PLAIN_M3U_CREDS, stream);
    expect(url).toMatch(/^\/api\/stream\?/);
    expect(url).toContain(
      encodeURIComponent("http://streams.example.test/live/stream-99.m3u8")
    );
  });
});