import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import { streamMatchesRegion } from "@/lib/geo-continent";
import {
  decodeM3uCatalogDiskFile,
  encodeM3uCatalogDiskFile,
} from "@/lib/m3u-column-binary";
import {
  materializeM3uLiveStream,
  m3uCatalogStreamCount,
} from "@/lib/m3u-compact-catalog";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import {
  readLiveCatalogDisk,
  writeLiveCatalogDisk,
} from "@/lib/xtream-catalog-disk-cache";

const REGION_FIXTURE_M3U = `#EXTM3U
#EXTINF:-1 tvg-id="espn.us" tvg-country="US" group-title="Sports",ESPN HD
http://example.test/live/espn.m3u8
#EXTINF:-1 tvg-id="tsn.ca" tvg-country="CA" group-title="Sports",TSN Sports
http://example.test/live/tsn.m3u8
#EXTINF:-1 tvg-id="cnn.us" group-title="Sports",Neutral CNN Feed
http://example.test/live/cnn.m3u8
#EXTINF:-1 tvg-id="feed.ao" tvg-country="AO" group-title="Sports",Neutral AO Feed
http://example.test/live/ao.m3u8
#EXTINF:-1 tvg-id="feed.bb" tvg-country="BB" group-title="Sports",Neutral BB Feed
http://example.test/live/bb.m3u8
#EXTINF:-1 tvg-id="tpa1.ao" tvg-country="AO" group-title="AO | TV",TPA 1 AO
http://example.test/live/tpa1.m3u8
#EXTINF:-1 tvg-id="usnet1.us" tvg-country="US" group-title="US | Net",US Net 1 US
http://example.test/live/usnet1.m3u8
#EXTINF:-1 tvg-id="cbc1.ca" tvg-country="CA" group-title="CA | Net",CBC 1 CA
http://example.test/live/cbc1.m3u8
`;

type RegionExpectation = {
  name: string;
  region: Parameters<typeof streamMatchesRegion>[2];
  want: boolean;
};

const expectations: RegionExpectation[] = [
  { name: "ESPN HD", region: "North America", want: true },
  { name: "ESPN HD", region: "Africa", want: false },
  { name: "TSN Sports", region: "North America", want: true },
  { name: "Neutral CNN Feed", region: "North America", want: true },
  { name: "Neutral AO Feed", region: "Africa", want: true },
  { name: "Neutral BB Feed", region: "Latin America", want: true },
  { name: "TPA 1 AO", region: "Africa", want: true },
  { name: "US Net 1 US", region: "North America", want: true },
  { name: "CBC 1 CA", region: "North America", want: true },
];

function regionMapFromColumns(
  columns: Awaited<ReturnType<typeof buildM3uLiveCatalogFromStream>>["columns"]
): Map<string, Partial<Record<string, boolean>>> {
  const out = new Map<string, Partial<Record<string, boolean>>>();
  const n = m3uCatalogStreamCount(columns);
  for (let i = 1; i <= n; i++) {
    const stream = materializeM3uLiveStream(columns, i);
    if (!stream) continue;
    const cat =
      columns.categories[columns.cat[i - 1]!]?.category_name ?? "";
    const row: Partial<Record<string, boolean>> = {};
    for (const r of [
      "North America",
      "Latin America",
      "Africa",
      "Europe",
      "Asia",
      "Middle East",
      "Oceania",
      "Other",
      "All",
    ] as const) {
      row[r] = streamMatchesRegion(stream.name, cat, r, stream);
    }
    out.set(stream.name, row);
  }
  return out;
}

describe("M3U disk cache v4 and stale versions", () => {
  it("fresh v4 ingest regions match expectations", async () => {
    const built = await buildM3uLiveCatalogFromStream(
      Readable.from([REGION_FIXTURE_M3U])
    );
    const espn = materializeM3uLiveStream(built.columns, 1);
    expect(espn?.m3u_tvg_country).toBe("US");
    expect(
      streamMatchesRegion(espn!.name, "Sports", "North America", espn!)
    ).toBe(true);
    const map = regionMapFromColumns(built.columns);
    for (const exp of expectations) {
      expect(map.get(exp.name)?.[exp.region], exp.name).toBe(exp.want);
    }
  });

  it("round-trips v4 disk and preserves regions", async () => {
    const built = await buildM3uLiveCatalogFromStream(
      Readable.from([REGION_FIXTURE_M3U])
    );
    const expires = Date.now() + 86_400_000;
    const file = encodeM3uCatalogDiskFile(
      built.columns,
      expires,
      built.columns.countByCategoryId
    );
    expect(file.readUInt8(4)).toBe(4);
    const decoded = decodeM3uCatalogDiskFile(file, Date.now(), {
      allowStale: true,
    });
    expect(decoded).toBeTruthy();
    expect(m3uCatalogStreamCount(decoded!.columns)).toBe(
      m3uCatalogStreamCount(built.columns)
    );
    const espnDisk = materializeM3uLiveStream(decoded!.columns, 1);
    expect(espnDisk?.m3u_tvg_country).toBe("US");
    const map = regionMapFromColumns(decoded!.columns);
    for (const exp of expectations) {
      expect(map.get(exp.name)?.[exp.region]).toBe(exp.want);
    }
  });

  it.each([2, 3] as const)(
    "rejects on-disk catalog version %i (forces playlist re-ingest)",
    async (legacyVer) => {
      const built = await buildM3uLiveCatalogFromStream(
        Readable.from([REGION_FIXTURE_M3U])
      );
      const expires = Date.now() + 86_400_000;
      const file = encodeM3uCatalogDiskFile(
        built.columns,
        expires,
        built.columns.countByCategoryId
      );
      file.writeUInt8(legacyVer, 4);
      expect(decodeM3uCatalogDiskFile(file, Date.now(), { allowStale: true })).toBeNull();
    }
  );

  it("readLiveCatalogDisk returns null for legacy .m3ubin version byte", async () => {
    const built = await buildM3uLiveCatalogFromStream(
      Readable.from([REGION_FIXTURE_M3U])
    );
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "streamly-m3u-mig-"));
    process.env.XTREAM_CACHE_DIR = tmp;
    const bundle = {
      categories: built.columns.categories,
      streams: [],
      countByCategoryId: built.columns.countByCategoryId,
      m3uStreamUrlPrefix: built.columns.m3uStreamUrlPrefix,
      m3uColumns: built.columns,
    };
    await writeLiveCatalogDisk("legacy-key", bundle);
    const names = fs.readdirSync(tmp);
    const binPath = path.join(
      tmp,
      names.find((n) => n.endsWith(".m3ubin"))!
    );
    const buf = fs.readFileSync(binPath);
    buf.writeUInt8(2, 4);
    fs.writeFileSync(binPath, buf);
    expect(await readLiveCatalogDisk("legacy-key", Date.now() + 60_000)).toBeNull();
  });
});