import { Readable } from "node:stream";
import { describe, expect, it } from "vitest";
import {
  materializeM3uLiveStream,
  m3uCatalogStreamCount,
} from "@/lib/m3u-compact-catalog";
import { buildM3uLiveCatalogFromStream } from "@/lib/m3u-playlist-parse";
import {
  lastUnquotedComma,
  parseExtinfLineBytes,
  utf8BytesToString,
} from "@/lib/m3u-playlist-scan-bytes";

function chunkStream(parts: (string | Buffer)[], size: number): Readable {
  const flat = Buffer.concat(
    parts.map((p) => (Buffer.isBuffer(p) ? p : Buffer.from(p, "utf8")))
  );
  let o = 0;
  return new Readable({
    read() {
      if (o >= flat.length) {
        this.push(null);
        return;
      }
      const slice = flat.subarray(o, o + size);
      o += slice.length;
      this.push(slice);
    },
  });
}

describe("byte-level M3U scan", () => {
  it("parses quoted attributes with commas and chunk-split EXTINF/URL", async () => {
    const line1 =
      '#EXTINF:-1 tvg-name="Alpha, Beta" group-title="News, Intl",Full Display\r\n';
    const line2 = "http://cdn.test/streams/live/one.m3u8\r\n";
    const body = Buffer.from(`#EXTM3U\n${line1}${line2}`, "utf8");
    const { columns, stats } = await buildM3uLiveCatalogFromStream(
      chunkStream([body], 17)
    );
    expect(stats.liveCount).toBe(1);
    const row = materializeM3uLiveStream(columns, 1);
    expect(row?.name).toBe("Full Display");
    expect(row?.direct_source).toContain("one.m3u8");
    expect(columns.categories[0]?.category_name).toBe("News, Intl");
  });

  it("skips UTF-8 BOM and preserves non-ASCII channel names", async () => {
    const name = "NHK 日本";
    const playlist = `\uFEFF#EXTM3U\n#EXTINF:-1 group-title="JP",${name}\nhttp://host/jp/1.m3u8\n`;
    const { columns } = await buildM3uLiveCatalogFromStream(
      chunkStream([playlist], 11)
    );
    expect(m3uCatalogStreamCount(columns)).toBe(1);
    expect(materializeM3uLiveStream(columns, 1)?.name).toBe(name);
  });

  it("lastUnquotedComma ignores commas inside quotes", () => {
    const buf = Buffer.from(
      ' group-title="A,B" tvg-id="x",Channel Name',
      "utf8"
    );
    const comma = lastUnquotedComma(buf, 0, buf.length);
    expect(comma).toBeGreaterThan(0);
    const fields = parseExtinfLineBytes(
      Buffer.from(`#EXTINF:-1${buf.toString("utf8")}`, "utf8"),
      0,
      Buffer.byteLength(`#EXTINF:-1${buf.toString("utf8")}`, "utf8")
    );
    expect(fields).toBeTruthy();
    expect(
      utf8BytesToString(
        Buffer.from(`#EXTINF:-1${buf.toString("utf8")}`, "utf8"),
        fields!.displayNameOff,
        fields!.displayNameEnd
      )
    ).toBe("Channel Name");
  });
});